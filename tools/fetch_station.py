"""Downloads CC0 space-station textures and models from Poly Haven into ../public/assets (1k, WebP), checking each file's MD5."""
import json, urllib.request, hashlib, pathlib, io
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "assets"
UA = {"User-Agent": "vibe-tribe-asset-fetch/1.0"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()
def webp(b, dest, q=80):
    Image.open(io.BytesIO(b)).convert("RGB").save(dest, "WEBP", quality=q, method=6)
TEXTURES = ["metal_plate", "metal_plate_02", "blue_metal_plate", "painted_metal_shutter", "metal_grate_rusty", "rock_boulder_dry", "laminate_floor", "herringbone_parquet", "long_white_tiles", "large_grey_tiles", "hangar_concrete_floor", "anti_skid_tiles", "rubber_tiles", "dashed_anti_skid_tiles", "leafy_grass", "hexagonal_concrete_paving"]
MODELS = ["street_lamp_01", "dining_table", "planter_box_03", "potted_plant_01", "hanging_industrial_lamp", "nettle_plant", "gallinera_table", "gallinera_chair", "vintage_spacecraft_instrument", "industrial_pipe_lamp", "Sofa_01", "vintage_day_bed", "ArmChair_01", "metal_stool_02", "side_table_tall_01", "metal_stool_01", "round_wooden_table_02", "calathea_orbifolia_01", "pachira_aquatica_01", "industrial_storage_cart", "industrial_pastic_container", "old_military_crate", "portable_searchlight"]
for t in TEXTURES:
    if (OUT / "tex" / (t + "_diff.webp")).exists(): continue
    try: f = json.loads(get("https://api.polyhaven.com/files/" + t))
    except Exception as e: print("skip", t, e); continue
    for key, name in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
        e = f.get(key, {}).get("1k", {}).get("jpg")
        if not e: print("no", key, t); continue
        b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
        webp(b, OUT / "tex" / f"{t}_{name}.webp", 90 if name == "nor" else 80)
    print("texture", t, "ok")
for m in MODELS:
    d = OUT / "models" / m
    if (d / f"{m}.gltf").exists(): continue
    try: f = json.loads(get("https://api.polyhaven.com/files/" + m))
    except Exception as e: print("skip", m, e); continue
    g = f.get("gltf", {}).get("1k", {}).get("gltf")
    if not g: print("no gltf", m); continue
    (d / "textures").mkdir(parents=True, exist_ok=True)
    doc = json.loads(get(g["url"]))
    ren = {}
    for rel, e in g.get("include", {}).items():
        b = get(e["url"]); assert hashlib.md5(b).hexdigest() == e["md5"]
        if rel.lower().endswith((".jpg", ".png")):
            nr = rel.rsplit(".", 1)[0] + ".webp"; webp(b, d / nr, 90 if "nor" in rel else 80); ren[rel] = nr
        else:
            (d / rel).parent.mkdir(parents=True, exist_ok=True); (d / rel).write_bytes(b)
    for im in doc.get("images", []):
        if im.get("uri") in ren: im["uri"] = ren[im["uri"]]; im["mimeType"] = "image/webp"
    (d / f"{m}.gltf").write_text(json.dumps(doc))
    print("model", m, "ok")
