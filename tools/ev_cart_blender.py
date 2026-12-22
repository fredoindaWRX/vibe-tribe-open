# Build an original two-seat electric solar cart and export it as a GLB.
# Units are metres; +Y forward in Blender becomes -Z in glTF, so the cart is modelled facing -Y and exports facing +Z.
import bpy, math, sys
from mathutils import Vector

out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene


def mat(name, col, rough=0.5, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    return m


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


BODY = mat('body_white', srgb('#eceee9'), 0.32, 0.0)
TRIM = mat('trim_graphite', srgb('#3a4045'), 0.45, 0.6)
SEAT = mat('seat_tan', srgb('#b4875a'), 0.7)
TIRE = mat('tire', srgb('#1d1e20'), 0.85)
RIM = mat('rim_silver', srgb('#c9ced2'), 0.25, 0.9)
SOLAR = mat('solar_cells', srgb('#1a2a52'), 0.18, 0.35)
GRID = mat('solar_grid', srgb('#c9ced2'), 0.3, 0.9)
LAMP = mat('lamp', srgb('#fff4dc'), 0.2, 0.0, srgb('#fff1d6'), 4.0)
TAIL = mat('tail', srgb('#c23a2e'), 0.3, 0.0, srgb('#ff3b2a'), 2.0)
ACCENT = mat('accent_leaf', srgb('#5fae7a'), 0.4, 0.1)


def finish(o, m, bevel=0.0, segs=3, smooth=True):
    o.data.materials.append(m)
    if bevel:
        bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = segs; bv.limit_method = 'ANGLE'
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
        try: o.data.set_sharp_from_angle(angle=math.radians(40))
        except Exception: pass
    return o


def box(name, size, loc, m, bevel=0.03, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    return finish(o, m, bevel, segs)


def cyl(name, r, depth, loc, rot, m, verts=32, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc, rotation=rot); o = bpy.context.object; o.name = name
    return finish(o, m, bevel)


# body tub: a rounded chassis, slightly tapered nose
body = box('body', (1.18, 2.3, 0.42), (0, 0, 0.5), BODY, 0.12, 4)
nose = box('nose', (1.1, 0.55, 0.38), (0, -1.05, 0.72), BODY, 0.16, 5)
dash = box('dash', (1.06, 0.16, 0.36), (0, -0.72, 0.92), TRIM, 0.05)
skirt = box('skirt', (1.2, 2.24, 0.06), (0, 0, 0.3), TRIM, 0.025)
stripe = box('leaf_stripe', (1.19, 1.6, 0.035), (0, 0.15, 0.62), ACCENT, 0.012)
# wheels: tyre (torus) + rim disc, flush under arches
for i, (x, y) in enumerate([(-0.56, -0.78), (0.56, -0.78), (-0.56, 0.8), (0.56, 0.8)]):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.2, minor_radius=0.09, major_segments=40, minor_segments=14, location=(x, y, 0.29), rotation=(0, math.pi / 2, 0))
    t = bpy.context.object; t.name = f'tyre{i}'; finish(t, TIRE)
    cyl(f'rim{i}', 0.17, 0.12, (x + (0.02 if x > 0 else -0.02), y, 0.29), (0, math.pi / 2, 0), RIM, 24, 0.01)
    cyl(f'hub{i}', 0.05, 0.14, (x + (0.03 if x > 0 else -0.03), y, 0.29), (0, math.pi / 2, 0), TRIM, 16)
# two bench seats with backrests
for j, y in enumerate([-0.18, 0.62]):
    box(f'seat{j}', (1.0, 0.5, 0.14), (0, y, 0.8), SEAT, 0.06, 4)
    box(f'back{j}', (1.0, 0.12, 0.46), (0, y + 0.27, 1.06), SEAT, 0.05, 4)
    box(f'seatbase{j}', (0.96, 0.46, 0.18), (0, y, 0.66), TRIM, 0.03)
# steering column and wheel
cyl('column', 0.025, 0.5, (0.25, -0.62, 1.12), (math.radians(-35), 0, 0), TRIM, 12)
bpy.ops.mesh.primitive_torus_add(major_radius=0.16, minor_radius=0.022, major_segments=36, minor_segments=10, location=(0.25, -0.48, 1.33), rotation=(math.radians(-35), 0, 0))
w = bpy.context.object; w.name = 'steering'; finish(w, TRIM)
# roof posts (slim, slightly raked) and the solar canopy
posts = [(-0.52, -0.62), (0.52, -0.62), (-0.52, 0.98), (0.52, 0.98)]
for i, (x, y) in enumerate(posts):
    cyl(f'post{i}', 0.03, 1.12, (x, y, 1.35), (0, 0, 0), RIM, 12)
roof = box('roof', (1.24, 2.08, 0.07), (0, 0.18, 1.93), BODY, 0.03, 3)
panel = box('solar_panel', (1.12, 1.94, 0.02), (0, 0.18, 1.97), SOLAR, 0.004, 1)
for k in range(1, 6):  # cell grid lines
    box(f'grid_y{k}', (1.1, 0.012, 0.006), (0, 0.18 - 0.97 + k * 1.94 / 6, 1.982), GRID, 0)
box('grid_x', (0.012, 1.92, 0.006), (0, 0.18, 1.982), GRID, 0)
# windscreen frame lip, headlights, tail lights, rear cargo basket
box('windscreen_lip', (1.08, 0.04, 0.05), (0, -0.62, 1.88), TRIM, 0.01)
for x in (-0.38, 0.38):
    cyl(f'headlamp{x:+.0f}', 0.07, 0.04, (x, -1.33, 0.78), (math.pi / 2, 0, 0), LAMP, 24)
    box(f'tail{x:+.0f}', (0.16, 0.03, 0.06), (x, 1.16, 0.62), TAIL, 0.01)
box('basket_floor', (0.96, 0.3, 0.03), (0, 1.07, 0.88), TRIM, 0.01)
for x in (-0.47, 0.47):
    box(f'basket_side{x:+.0f}', (0.025, 0.3, 0.18), (x, 1.07, 0.98), TRIM, 0.006)
box('basket_back', (0.96, 0.025, 0.18), (0, 1.21, 0.98), TRIM, 0.006)
# charge port glow on the side
box('charge_port', (0.01, 0.1, 0.05), (0.6, 0.98, 0.56), ACCENT, 0)

for o in S.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = S.objects[0]
for o in S.objects:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = body
bpy.ops.object.join(); body.name = 'ev_solar_cart'
bpy.ops.export_scene.gltf(filepath=out, export_format='GLTF_SEPARATE' if out.endswith('.gltf') else 'GLB', export_apply=True, export_yup=True)
print('exported', out, len(body.data.polygons))
