"""
Warkop Chaos 3D — Blender 5.3 Asset Builder
Exports 3 lightweight stylized low-poly GLB bundles into public/assets/models/:
  1. warkop_scene.glb  (tent, gerobak, tables, stools, sink, catur table, tiang listrik, lamps)
  2. warkop_chars.glb  (customer, mas warkop, kucing oren, tukang parkir, pengamen, emak razia)
  3. warkop_props.glb  (kopi, indomie, es teh, gorengan, piring kotor, catur board, tumpeng, pickup truck, cloud, gold chair)
"""

import math
import os
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "assets", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.72, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=16, mat=None, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cone(name, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=16, mat=None, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=16, rings=10, mat=None, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    if scale != (1, 1, 1):
        obj.scale = scale
        bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_plane(name, w, h, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (w, h, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[GLB] Exported {filename} ({size_kb:.1f} KB)")


# ============================================================
# NOTE: Blender uses Z-up; glTF export maps Blender (X, Y, Z) -> Three.js (X, Z, -Y)
# So in Blender: Y = -Three.Z (back wall is +Y, street front is -Y)
# ============================================================

def build_scene_glb():
    clear_scene()
    m_asphalt = make_mat("Asphalt", (0.14, 0.16, 0.21), 0.92)
    m_sidewalk = make_mat("Sidewalk", (0.48, 0.46, 0.42), 0.85)
    m_curb = make_mat("Curb", (0.85, 0.80, 0.68), 0.8)
    m_stripe = make_mat("RoadStripe", (0.94, 0.82, 0.25), 0.7)
    m_wood = make_mat("WoodWarm", (0.52, 0.30, 0.14), 0.72)
    m_wood_dark = make_mat("WoodDark", (0.30, 0.17, 0.08), 0.78)
    m_wood_top = make_mat("WoodTableTop", (0.64, 0.39, 0.19), 0.55)
    m_tarp_blue = make_mat("TarpBlue", (0.09, 0.38, 0.78), 0.68)
    m_tarp_orange = make_mat("TarpOrange", (0.94, 0.46, 0.10), 0.68)
    m_tarp_green = make_mat("TarpGreen", (0.12, 0.56, 0.32), 0.68)
    m_pole = make_mat("SteelPole", (0.28, 0.31, 0.35), 0.45, 0.65)
    m_concrete_pole = make_mat("ConcretePole", (0.52, 0.53, 0.55), 0.9)
    m_stool_red = make_mat("StoolRed", (0.84, 0.16, 0.16), 0.35)
    m_stool_blue = make_mat("StoolBlue", (0.14, 0.42, 0.84), 0.35)
    m_glass = make_mat("Glass", (0.76, 0.92, 0.96), 0.15, 0.1)
    m_gold = make_mat("GoldFrame", (0.95, 0.74, 0.18), 0.22, 0.88)
    m_metal = make_mat("Metal", (0.68, 0.72, 0.76), 0.30, 0.82)
    m_bulb = make_mat("WarmBulb", (1.0, 0.90, 0.62), 0.1, 0.0, (1.0, 0.82, 0.42), 5.0)
    m_canvas_white = make_mat("CanvasWhite", (0.96, 0.94, 0.86), 0.8)
    m_flame = make_mat("StoveFlame", (0.22, 0.62, 1.0), 0.2, 0.0, (0.25, 0.72, 1.0), 3.0)
    m_basin = make_mat("BasinBlue", (0.16, 0.58, 0.82), 0.35)
    m_water = make_mat("Water", (0.35, 0.78, 0.94), 0.12)
    m_wall_back = make_mat("BackWall", (0.22, 0.29, 0.38), 0.88)

    root = add_empty("WarkopScene")

    # Ground: sidewalk (where warkop stands, Blender Y = -3.0..+4.2) & asphalt street (Blender Y = -7.5..-3.0)
    add_box("Sidewalk_Floor", (15.0, 7.6, 0.18), loc=(0, 0.75, -0.09), mat=m_sidewalk, parent=root)
    add_box("Curb_Edge", (15.0, 0.28, 0.20), loc=(0, -3.0, -0.08), mat=m_curb, parent=root)
    add_box("Asphalt_Road", (18.0, 5.2, 0.16), loc=(0, -5.6, -0.14), mat=m_asphalt, parent=root)
    for i in range(-3, 4):
        add_box(f"Road_Dash_{i}", (1.1, 0.14, 0.02), loc=(i * 2.2, -5.2, -0.05), mat=m_stripe, parent=root)

    # Back wall & tarpaulin shelter (open front so elevated camera sees everything cleanly!)
    add_box("Back_Wall", (9.2, 0.22, 3.2), loc=(0, 3.85, 1.6), mat=m_wall_back, parent=root)
    # Striped tarp backdrop (lower half behind gerobak)
    for i in range(6):
        mat_t = m_tarp_blue if i % 2 == 0 else m_tarp_orange
        add_box(f"Back_Tarp_{i}", (1.5, 0.08, 2.75), loc=(-3.75 + i * 1.5, 3.68, 1.45), mat=mat_t, parent=root)

    # Side tarp half-walls
    add_box("Left_Tarp", (0.08, 4.4, 2.5), loc=(-4.55, 1.5, 1.35), mat=m_tarp_green, parent=root)
    add_box("Right_Tarp", (0.08, 4.4, 2.5), loc=(4.55, 1.5, 1.35), mat=m_tarp_blue, parent=root)

    # Tent poles
    for px, py in [(-4.5, 3.65), (4.5, 3.65), (-4.5, -2.1), (4.5, -2.1), (0.0, 3.65)]:
        add_cyl(f"Pole_{px}_{py}", 0.075, 3.15, loc=(px, py, 1.57), verts=10, mat=m_pole, parent=root)

    # Roof beam + slanted back awning ONLY (front open for unobstructed 9:16 camera!)
    add_box("Front_Beam", (9.3, 0.14, 0.14), loc=(0, -2.1, 3.1), mat=m_wood_dark, parent=root)
    add_box("Back_Beam", (9.3, 0.14, 0.14), loc=(0, 3.65, 3.55), mat=m_wood_dark, parent=root)
    add_box("Roof_Back_Awning", (9.6, 2.8, 0.08), loc=(0, 2.35, 3.45), rot=(-0.14, 0, 0), mat=m_tarp_blue, parent=root)
    # Trim accent stripe on roof edge
    add_box("Roof_Trim", (9.65, 0.25, 0.14), loc=(0, 0.98, 3.24), mat=m_tarp_orange, parent=root)

    # Overhead Spanduk banner plane (Three.js replaces texture dynamically!)
    # Faces -Y (front camera)
    add_plane("Spanduk_Frame", 6.2, 1.38, loc=(0, -2.02, 3.35), rot=(math.pi / 2, 0, 0), mat=m_wood_dark, parent=root)
    add_plane("Spanduk_Plane", 6.0, 1.24, loc=(0, -2.06, 3.35), rot=(math.pi / 2, 0, 0), mat=m_canvas_white, parent=root)

    # Hanging warm bulbs
    for bx in [-3.1, -1.55, 0.0, 1.55, 3.1]:
        add_cyl(f"Cord_{bx}", 0.015, 0.42, loc=(bx, -1.5, 2.88), verts=6, mat=m_wood_dark, parent=root)
        add_sphere(f"Bulb_{bx}", 0.11, loc=(bx, -1.5, 2.66), segs=12, rings=8, mat=m_bulb, parent=root)

    # Gerobak Counter at back (Blender Y = +2.35)
    add_box("Gerobak_Base", (5.4, 1.05, 0.98), loc=(0, 2.45, 0.49), mat=m_wood, parent=root, bevel=0.03)
    add_box("Gerobak_Top", (5.6, 1.18, 0.10), loc=(0, 2.45, 1.02), mat=m_wood_top, parent=root, bevel=0.02)
    # Glass display box (etalase gorengan/indomie) on left of gerobak
    add_box("Etalase_Frame", (1.85, 0.72, 0.75), loc=(-1.45, 2.38, 1.44), mat=m_glass, parent=root)
    add_box("Etalase_Top", (1.92, 0.78, 0.06), loc=(-1.45, 2.38, 1.83), mat=m_wood_dark, parent=root)
    # Gas stove + wok in center
    add_box("Stove_Body", (0.85, 0.60, 0.16), loc=(0.35, 2.45, 1.15), mat=m_metal, parent=root)
    add_cyl("Stove_Burner", 0.16, 0.05, loc=(0.35, 2.45, 1.24), verts=14, mat=m_flame, parent=root)
    add_cyl("Stove_Wok", 0.30, 0.14, loc=(0.35, 2.45, 1.33), verts=14, mat=m_pole, parent=root)
    # Cashier wooden box on right (Kucing Oren sits right next to it!)
    add_box("Cashier_Box", (0.68, 0.48, 0.32), loc=(1.85, 2.35, 1.23), mat=m_wood_dark, parent=root, bevel=0.02)
    add_box("Cashier_Knob", (0.14, 0.06, 0.06), loc=(1.85, 2.10, 1.23), mat=m_gold, parent=root)

    # Diegetic Bingkai Emas Sultan on back wall behind gerobak (faces front -Y)
    add_box("Gold_Frame_Border", (1.58, 0.10, 1.58), loc=(0.0, 3.55, 2.25), mat=m_gold, parent=root, bevel=0.03)
    add_plane("Gold_Frame_Canvas", 1.32, 1.32, loc=(0.0, 3.48, 2.25), rot=(math.pi / 2, 0, 0), mat=m_canvas_white, parent=root)

    # Retro Warkop Calendar on back wall beside Sultan Gold Frame
    add_plane("Calendar_Plane", 0.85, 1.12, loc=(2.05, 3.50, 2.22), rot=(math.pi / 2, 0, 0), mat=m_canvas_white, parent=root)

    # Two long wooden dining tables (Left x=-1.65, Right x=+1.65, Blender Y = 0.05)
    for tid, tx in [("L", -1.65), ("R", 1.65)]:
        add_box(f"Table_{tid}_Top", (2.15, 0.92, 0.10), loc=(tx, 0.05, 0.72), mat=m_wood_top, parent=root, bevel=0.02)
        for lx in (-0.9, 0.9):
            for ly in (-0.34, 0.34):
                add_box(f"Table_{tid}_Leg_{lx}_{ly}", (0.09, 0.09, 0.70), loc=(tx + lx, 0.05 + ly, 0.35), mat=m_wood_dark, parent=root)

    # 12 Plastic stools (6 per table, red & blue alternating)
    seat_idx = 0
    for tx in (-1.65, 1.65):
        for sy in (0.78, -0.68):  # back row, front row
            for sx_off in (-0.70, 0.0, 0.70):
                mat_s = m_stool_red if seat_idx % 2 == 0 else m_stool_blue
                add_cyl(f"Stool_{seat_idx}", 0.22, 0.44, loc=(tx + sx_off, 0.05 + sy, 0.22), verts=10, mat=mat_s, parent=root)
                seat_idx += 1

    # Corner Catur Table (left front: Blender X=-3.55, Y=-0.75)
    add_box("Catur_Table_Top", (0.95, 0.95, 0.09), loc=(-3.55, -0.75, 0.68), mat=m_wood_top, parent=root, bevel=0.02)
    add_box("Catur_Table_Leg", (0.14, 0.14, 0.66), loc=(-3.55, -0.75, 0.33), mat=m_wood_dark, parent=root)
    add_cyl("Catur_Stool_0", 0.21, 0.42, loc=(-3.55, -0.05, 0.21), verts=10, mat=m_stool_blue, parent=root)
    add_cyl("Catur_Stool_1", 0.21, 0.42, loc=(-3.55, -1.45, 0.21), verts=10, mat=m_stool_red, parent=root)

    # Cuci Piring Sink Station (left back: Blender X=-3.6, Y=1.9)
    add_box("Sink_Stand", (1.15, 0.85, 0.78), loc=(-3.65, 1.85, 0.39), mat=m_wood_dark, parent=root)
    add_box("Sink_Basin", (0.92, 0.64, 0.26), loc=(-3.65, 1.85, 0.88), mat=m_basin, parent=root, bevel=0.03)
    add_box("Sink_Water", (0.80, 0.52, 0.04), loc=(-3.65, 1.85, 0.97), mat=m_water, parent=root)
    add_cyl("Sink_Faucet", 0.04, 0.38, loc=(-3.65, 2.18, 1.15), verts=8, mat=m_metal, parent=root)

    # Electric Pole (Tiang Listrik) at front-right (Blender X=3.85, Y=-2.6) + Poster Buronan Plane
    add_cyl("Tiang_Listrik", 0.16, 4.8, loc=(3.85, -2.55, 2.35), verts=12, mat=m_concrete_pole, parent=root)
    add_box("Poster_Buronan_Back", (1.06, 0.06, 1.36), loc=(3.85, -2.74, 1.72), mat=m_wood_dark, parent=root)
    add_plane("Poster_Buronan_Plane", 0.98, 1.28, loc=(3.85, -2.78, 1.72), rot=(math.pi / 2, 0, 0), mat=m_canvas_white, parent=root)

    export_glb("warkop_scene.glb")


def build_chibi_base(prefix, root, shirt_color, skin_color, hair_color, pants_color, x_offset=0.0, apron=False, daster=False):
    m_shirt = make_mat(f"{prefix}_Shirt", shirt_color, 0.6)
    m_skin = make_mat(f"{prefix}_Skin", skin_color, 0.55)
    m_hair = make_mat(f"{prefix}_Hair", hair_color, 0.72)
    m_pants = make_mat(f"{prefix}_Pants", pants_color, 0.75)
    m_eye = make_mat(f"{prefix}_Eye", (0.06, 0.06, 0.08), 0.15)
    m_afro = make_mat(f"{prefix}_Afro", (0.08, 0.07, 0.07), 0.95)
    m_phone = make_mat(f"{prefix}_Phone", (0.15, 0.85, 1.0), 0.1, 0.0, (0.28, 0.88, 1.0), 2.5)

    char = add_empty(prefix, (x_offset, 0, 0), parent=root)

    # Legs / Daster skirt
    if daster:
        add_cone(f"{prefix}_Body", 0.34, 0.20, 0.68, loc=(0, 0, 0.42), verts=12, mat=m_shirt, parent=char)
    else:
        add_cyl(f"{prefix}_LegL", 0.085, 0.32, loc=(-0.11, 0, 0.16), verts=10, mat=m_pants, parent=char)
        add_cyl(f"{prefix}_LegR", 0.085, 0.32, loc=(0.11, 0, 0.16), verts=10, mat=m_pants, parent=char)
        add_box(f"{prefix}_Body", (0.40, 0.28, 0.44), loc=(0, 0, 0.52), mat=m_shirt, parent=char, bevel=0.06)

    if apron:
        m_apron = make_mat(f"{prefix}_Apron", (0.94, 0.92, 0.84), 0.65)
        add_box(f"{prefix}_Apron", (0.34, 0.05, 0.46), loc=(0, -0.15, 0.46), mat=m_apron, parent=char, bevel=0.01)

    # Head
    head = add_sphere(f"{prefix}_Head", 0.27, loc=(0, 0, 0.98), segs=16, rings=12, mat=m_skin, parent=char)
    # Eyes (facing -Y in Blender -> +Z in Three.js)
    add_sphere(f"{prefix}_EyeL", 0.036, loc=(-0.09, -0.24, 0.02), segs=8, rings=6, mat=m_eye, parent=head)
    add_sphere(f"{prefix}_EyeR", 0.036, loc=(0.09, -0.24, 0.02), segs=8, rings=6, mat=m_eye, parent=head)

    # Hair cap
    add_sphere(f"{prefix}_Hair", 0.285, loc=(0, 0.03, 0.08), scale=(1.02, 0.98, 0.82), segs=14, rings=10, mat=m_hair, parent=head)
    # Charred Afro (hidden by default in Three.js until Kompor Meledak!)
    add_sphere(f"{prefix}_Hair_Afro", 0.36, loc=(0, 0.02, 0.14), scale=(1.08, 1.0, 0.92), segs=12, rings=8, mat=m_afro, parent=head)

    # Arms
    arm_l = add_cyl(f"{prefix}_ArmL", 0.065, 0.34, loc=(-0.27, 0, 0.54), rot=(0, 0.18, 0), verts=8, mat=m_skin, parent=char)
    arm_r = add_cyl(f"{prefix}_ArmR", 0.065, 0.34, loc=(0.27, 0, 0.54), rot=(0, -0.18, 0), verts=8, mat=m_skin, parent=char)

    # Glowing Phone (hidden until wifi/mabar/byarpet!)
    add_box(f"{prefix}_Phone_Mesh", (0.11, 0.03, 0.18), loc=(0.0, -0.18, -0.16), mat=m_phone, parent=arm_r)
    return char, head, arm_l, arm_r


def build_chars_glb():
    clear_scene()
    root = add_empty("WarkopChars")

    # 1. Generic Customer Chibi + Kupon Pelanggan Tetap Accessories (hidden by default in Three.js)
    cust, cust_head, _, _ = build_chibi_base("Char_Customer", root, (0.25, 0.55, 0.92), (0.95, 0.78, 0.62), (0.14, 0.10, 0.08), (0.22, 0.24, 0.30), x_offset=0.0)
    m_peci = make_mat("AccPeci", (0.06, 0.06, 0.08), 0.9)
    m_shades = make_mat("AccShades", (0.04, 0.04, 0.06), 0.15, 0.5)
    m_guitar = make_mat("AccGuitar", (0.72, 0.42, 0.16), 0.55)
    add_box("Acc_Peci", (0.36, 0.34, 0.16), loc=(0, 0.02, 0.28), mat=m_peci, parent=cust_head, bevel=0.02)
    add_box("Acc_Kacamata", (0.32, 0.06, 0.10), loc=(0, -0.25, 0.02), mat=m_shades, parent=cust_head, bevel=0.01)
    gitar = add_sphere("Acc_Gitar", 0.19, loc=(0.06, 0.22, 0.48), scale=(0.9, 0.3, 1.25), segs=10, rings=8, mat=m_guitar, parent=cust)
    add_box("Acc_Gitar_Neck", (0.06, 0.04, 0.46), loc=(0.0, 0.0, 0.34), rot=(0, -0.35, 0), mat=make_mat("GitarNeck", (0.30, 0.16, 0.08)), parent=gitar)

    # 2. Mas Warkop (with apron, Sapu Lidi, Ember)
    mas, _, _, mas_arm_r = build_chibi_base("Char_MasWarkop", root, (0.15, 0.62, 0.38), (0.90, 0.72, 0.55), (0.10, 0.08, 0.06), (0.18, 0.20, 0.24), x_offset=2.0, apron=True)
    m_broom = make_mat("BroomStick", (0.58, 0.38, 0.16), 0.8)
    m_bristle = make_mat("BroomBristle", (0.76, 0.62, 0.24), 0.9)
    m_bucket = make_mat("BucketRed", (0.90, 0.20, 0.18), 0.35)
    sapu = add_cyl("Sapu_Lidi", 0.028, 1.15, loc=(0.0, -0.22, 0.0), rot=(0.45, 0, 0), verts=8, mat=m_broom, parent=mas_arm_r)
    add_cone("Sapu_Bristle", 0.16, 0.04, 0.42, loc=(0, 0, 0.58), verts=10, mat=m_bristle, parent=sapu)
    add_cone("Ember_Mesh", 0.18, 0.24, 0.32, loc=(0.0, -0.28, -0.18), verts=12, mat=m_bucket, parent=mas_arm_r)

    # 3. Kucing Oren (Chonky tabby cat + glowing eyes + sunglasses)
    cat = add_empty("Char_KucingOren", (4.0, 0, 0), parent=root)
    m_oren = make_mat("OrenFur", (0.96, 0.54, 0.12), 0.78)
    m_cream = make_mat("OrenCream", (0.98, 0.90, 0.76), 0.8)
    m_eye_glow = make_mat("CatEyeGlow", (0.95, 1.0, 0.25), 0.1, 0.0, (0.95, 1.0, 0.20), 6.0)
    m_sunglass = make_mat("Sunglasses", (0.04, 0.04, 0.06), 0.12, 0.4)
    add_sphere("Cat_Body", 0.26, loc=(0, 0.05, 0.24), scale=(0.95, 1.25, 0.85), segs=12, rings=10, mat=m_oren, parent=cat)
    cat_head = add_sphere("Cat_Head", 0.20, loc=(0, -0.26, 0.36), segs=12, rings=10, mat=m_oren, parent=cat)
    add_cone("Cat_EarL", 0.075, 0.01, 0.14, loc=(-0.12, -0.02, 0.17), verts=6, mat=m_oren, parent=cat_head)
    add_cone("Cat_EarR", 0.075, 0.01, 0.14, loc=(0.12, -0.02, 0.17), verts=6, mat=m_oren, parent=cat_head)
    add_sphere("Cat_Muzzle", 0.08, loc=(0, -0.17, -0.03), scale=(1.1, 0.6, 0.7), segs=8, rings=6, mat=m_cream, parent=cat_head)
    add_sphere("EyeGlow_L", 0.04, loc=(-0.075, -0.18, 0.03), segs=8, rings=6, mat=m_eye_glow, parent=cat_head)
    add_sphere("EyeGlow_R", 0.04, loc=(0.075, -0.18, 0.03), segs=8, rings=6, mat=m_eye_glow, parent=cat_head)
    add_box("Kacamata_Hitam", (0.28, 0.05, 0.09), loc=(0, -0.21, 0.03), mat=m_sunglass, parent=cat_head, bevel=0.01)
    # Lv3 Sultan Gold Chain collar around Kucing Oren neck
    m_chain = make_mat("CatGoldChainMat", (1.0, 0.80, 0.14), 0.18, 0.95)
    add_cyl("Cat_GoldChain", 0.19, 0.055, loc=(0, -0.14, 0.26), rot=(0.45, 0, 0), verts=14, mat=m_chain, parent=cat)
    add_cyl("Cat_Tail", 0.04, 0.38, loc=(0, 0.36, 0.34), rot=(-0.65, 0, 0), verts=8, mat=m_oren, parent=cat)

    # 3b. Baby Kitten (Geng Kucing Oren)
    kit = add_empty("Char_Kitten", (4.8, 0, 0), parent=root)
    add_sphere("Kit_Body", 0.15, loc=(0, 0.03, 0.14), scale=(0.95, 1.2, 0.85), segs=10, rings=8, mat=m_oren, parent=kit)
    kit_head = add_sphere("Kit_Head", 0.12, loc=(0, -0.15, 0.22), segs=10, rings=8, mat=m_oren, parent=kit)
    add_cone("Kit_EarL", 0.045, 0.01, 0.08, loc=(-0.07, -0.01, 0.10), verts=6, mat=m_oren, parent=kit_head)
    add_cone("Kit_EarR", 0.045, 0.01, 0.08, loc=(0.07, -0.01, 0.10), verts=6, mat=m_oren, parent=kit_head)
    add_cyl("Kit_Tail", 0.025, 0.22, loc=(0, 0.22, 0.20), rot=(-0.65, 0, 0), verts=6, mat=m_oren, parent=kit)

    # 4. Tukang Parkir (orange vest + cap)
    parkir, p_head, _, _ = build_chibi_base("Char_TukangParkir", root, (0.98, 0.42, 0.05), (0.86, 0.66, 0.50), (0.12, 0.10, 0.08), (0.18, 0.22, 0.30), x_offset=6.0)
    m_vest_stripe = make_mat("VestStripe", (0.85, 1.0, 0.22), 0.3, 0.0, (0.8, 1.0, 0.2), 1.5)
    add_box("Parkir_Stripe", (0.42, 0.30, 0.07), loc=(0, 0, 0.50), mat=m_vest_stripe, parent=parkir)
    add_cyl("Parkir_Cap", 0.28, 0.10, loc=(0, 0, 0.24), verts=12, mat=make_mat("ParkirCap", (0.12, 0.20, 0.38)), parent=p_head)

    # 5. Pengamen (with Ukulele)
    peng, _, _, peng_arm_r = build_chibi_base("Char_Pengamen", root, (0.45, 0.28, 0.72), (0.88, 0.68, 0.52), (0.16, 0.10, 0.06), (0.24, 0.20, 0.16), x_offset=8.0)
    uku = add_sphere("Ukulele_Mesh", 0.14, loc=(-0.16, -0.22, -0.05), scale=(0.8, 0.35, 1.1), segs=10, rings=8, mat=make_mat("UkuWood", (0.76, 0.46, 0.18)), parent=peng_arm_r)
    add_box("Uku_Neck", (0.045, 0.03, 0.34), loc=(0, 0, 0.22), mat=make_mat("UkuNeck", (0.38, 0.20, 0.10)), parent=uku)

    # 6. Emak Razia (flowery pink daster + Sandal Jepit!)
    emak, _, _, emak_arm_r = build_chibi_base("Char_EmakRazia", root, (0.94, 0.34, 0.58), (0.92, 0.74, 0.58), (0.10, 0.08, 0.08), (0.94, 0.34, 0.58), x_offset=10.0, daster=True)
    m_sandal = make_mat("SandalJepit", (0.10, 0.78, 0.88), 0.5)
    add_box("Sandal_Jepit", (0.14, 0.05, 0.32), loc=(0.0, -0.20, -0.10), mat=m_sandal, parent=emak_arm_r, bevel=0.01)

    # 7. Mas Pocong (cute bundled shroud + tied top knot)
    poc = add_empty("Char_Pocong", (12.0, 0, 0), parent=root)
    m_shroud = make_mat("PocongWhite", (0.95, 0.96, 0.98), 0.85)
    m_poc_eye = make_mat("PocongEye", (0.08, 0.08, 0.12), 0.2)
    add_cyl("Poc_Body", 0.24, 1.05, loc=(0, 0, 0.55), verts=14, mat=m_shroud, parent=poc)
    add_sphere("Poc_Head", 0.26, loc=(0, 0, 1.15), segs=12, rings=10, mat=m_shroud, parent=poc)
    add_cone("Poc_Knot", 0.14, 0.04, 0.30, loc=(0, 0, 1.48), verts=10, mat=m_shroud, parent=poc)
    add_sphere("Poc_EyeL", 0.04, loc=(-0.09, -0.23, 1.18), segs=8, rings=6, mat=m_poc_eye, parent=poc)
    add_sphere("Poc_EyeR", 0.04, loc=(0.09, -0.23, 1.18), segs=8, rings=6, mat=m_poc_eye, parent=poc)

    # 8. Mbak Kunti (floating white dress + long dark hair)
    kun = add_empty("Char_Kunti", (13.8, 0, 0), parent=root)
    m_kunti_hair = make_mat("KuntiHair", (0.05, 0.05, 0.07), 0.8)
    add_cone("Kun_Dress", 0.38, 0.18, 1.15, loc=(0, 0, 0.68), verts=14, mat=m_shroud, parent=kun)
    kun_head = add_sphere("Kun_Head", 0.25, loc=(0, 0, 1.38), segs=12, rings=10, mat=make_mat("KuntiSkin", (0.90, 0.92, 0.94)), parent=kun)
    add_sphere("Kun_HairBack", 0.28, loc=(0, 0.08, -0.05), scale=(1.05, 0.9, 1.45), segs=12, rings=8, mat=m_kunti_hair, parent=kun_head)
    add_sphere("Kun_EyeL", 0.036, loc=(-0.09, -0.22, 0.02), segs=8, rings=6, mat=m_poc_eye, parent=kun_head)
    add_sphere("Kun_EyeR", 0.036, loc=(0.09, -0.22, 0.02), segs=8, rings=6, mat=m_poc_eye, parent=kun_head)

    # 9. Abang Ojol (bright green jacket + helmet)
    ojol, o_head, _, _ = build_chibi_base("Char_Ojol", root, (0.06, 0.68, 0.30), (0.88, 0.70, 0.54), (0.10, 0.08, 0.06), (0.16, 0.20, 0.28), x_offset=15.6)
    add_sphere("Ojol_Helmet", 0.31, loc=(0, 0.0, 0.07), segs=12, rings=10, mat=make_mat("OjolHelmet", (0.05, 0.74, 0.34)), parent=o_head)

    # 10. Hansip Ronda (olive uniform + helmet + flashlight + kentongan)
    han, h_head, h_arm_l, h_arm_r = build_chibi_base("Char_Hansip", root, (0.28, 0.42, 0.24), (0.86, 0.68, 0.52), (0.12, 0.10, 0.08), (0.22, 0.30, 0.20), x_offset=17.4)
    add_sphere("Hansip_Helmet", 0.30, loc=(0, 0.0, 0.10), scale=(1.05, 1.05, 0.78), segs=12, rings=8, mat=make_mat("HansipHelm", (0.18, 0.32, 0.16)), parent=h_head)
    add_cyl("Hansip_Kentongan", 0.07, 0.44, loc=(0.0, -0.22, -0.05), verts=10, mat=make_mat("Kentongan", (0.66, 0.48, 0.22)), parent=h_arm_r)
    add_cyl("Hansip_Senter", 0.05, 0.26, loc=(0.0, -0.20, 0.0), rot=(math.pi / 2, 0, 0), verts=8, mat=make_mat("SenterGlow", (1.0, 0.96, 0.70), 0.2, 0.0, (1.0, 0.94, 0.60), 4.0), parent=h_arm_l)

    export_glb("warkop_chars.glb")


def build_props_glb():
    clear_scene()
    root = add_empty("WarkopProps")

    m_white = make_mat("Porcelain", (0.96, 0.95, 0.92), 0.25)
    m_coffee = make_mat("Coffee", (0.14, 0.08, 0.04), 0.18)
    m_noodle = make_mat("Noodle", (0.96, 0.82, 0.28), 0.65)
    m_egg = make_mat("EggWhite", (0.98, 0.98, 0.96), 0.4)
    m_yolk = make_mat("EggYolk", (0.98, 0.56, 0.05), 0.25)
    m_tea = make_mat("EsTeh", (0.76, 0.38, 0.08), 0.18)
    m_fried = make_mat("Gorengan", (0.86, 0.58, 0.16), 0.78)
    m_dirty = make_mat("DirtyPlate", (0.68, 0.64, 0.58), 0.7)
    m_rice = make_mat("TumpengRice", (0.98, 0.80, 0.12), 0.65)
    m_leaf = make_mat("BananaLeaf", (0.14, 0.58, 0.22), 0.65)
    m_gold = make_mat("GoldChair", (0.98, 0.78, 0.14), 0.2, 0.9)
    m_cloud = make_mat("RainCloud", (0.46, 0.52, 0.62), 0.9)
    m_truck = make_mat("TruckBlue", (0.12, 0.52, 0.86), 0.38, 0.2)
    m_speaker = make_mat("SpeakerBlack", (0.10, 0.10, 0.12), 0.6)
    m_tire = make_mat("Tire", (0.08, 0.08, 0.09), 0.9)

    # Prop_Kopi
    kopi = add_empty("Prop_Kopi", (0, 0, 0), parent=root)
    add_cyl("Kopi_Cup", 0.075, 0.14, loc=(0, 0, 0.07), verts=12, mat=m_white, parent=kopi)
    add_cyl("Kopi_Top", 0.068, 0.02, loc=(0, 0, 0.135), verts=12, mat=m_coffee, parent=kopi)

    # Prop_Indomie
    mie = add_empty("Prop_Indomie", (0.6, 0, 0), parent=root)
    add_cone("Mie_Bowl", 0.14, 0.08, 0.12, loc=(0, 0, 0.06), rot=(math.pi, 0, 0), verts=14, mat=m_white, parent=mie)
    add_sphere("Mie_Noodles", 0.12, loc=(0, 0, 0.11), scale=(1, 1, 0.4), segs=10, rings=6, mat=m_noodle, parent=mie)
    add_sphere("Mie_Egg", 0.06, loc=(0.03, -0.02, 0.145), scale=(1, 1, 0.35), segs=8, rings=6, mat=m_egg, parent=mie)
    add_sphere("Mie_Yolk", 0.032, loc=(0.03, -0.02, 0.165), scale=(1, 1, 0.6), segs=8, rings=6, mat=m_yolk, parent=mie)

    # Prop_EsTeh
    teh = add_empty("Prop_EsTeh", (1.2, 0, 0), parent=root)
    add_cyl("Teh_Glass", 0.065, 0.20, loc=(0, 0, 0.10), verts=12, mat=m_tea, parent=teh)

    # Prop_Gorengan
    gor = add_empty("Prop_Gorengan", (1.8, 0, 0), parent=root)
    add_cyl("Gor_Plate", 0.13, 0.025, loc=(0, 0, 0.012), verts=12, mat=m_white, parent=gor)
    add_sphere("Gor_Bakwan1", 0.065, loc=(-0.03, 0.02, 0.045), scale=(1, 0.9, 0.45), segs=8, rings=6, mat=m_fried, parent=gor)
    add_sphere("Gor_Bakwan2", 0.06, loc=(0.04, -0.03, 0.055), scale=(1, 0.9, 0.45), segs=8, rings=6, mat=m_fried, parent=gor)

    # Prop_PiringKotor
    pir = add_empty("Prop_PiringKotor", (2.4, 0, 0), parent=root)
    add_cyl("Dirty_Disc", 0.15, 0.03, loc=(0, 0, 0.015), verts=12, mat=m_dirty, parent=pir)

    # Prop_CaturBoard
    catur = add_empty("Prop_CaturBoard", (3.2, 0, 0), parent=root)
    add_box("Catur_Frame", (0.58, 0.58, 0.04), loc=(0, 0, 0.02), mat=make_mat("CaturFrame", (0.28, 0.16, 0.08)), parent=catur)
    for r in range(4):
        for c in range(4):
            sq_mat = m_white if (r + c) % 2 == 0 else m_speaker
            add_box(f"Catur_Sq_{r}_{c}", (0.125, 0.125, 0.02), loc=(-0.1875 + c * 0.125, -0.1875 + r * 0.125, 0.045), mat=sq_mat, parent=catur)

    # Prop_Tumpeng
    tump = add_empty("Prop_Tumpeng", (4.5, 0, 0), parent=root)
    add_cyl("Tumpeng_Base", 0.65, 0.08, loc=(0, 0, 0.04), verts=18, mat=m_leaf, parent=tump)
    add_cone("Tumpeng_Rice", 0.44, 0.02, 0.95, loc=(0, 0, 0.55), verts=16, mat=m_rice, parent=tump)

    # Prop_RainCloud
    cloud = add_empty("Prop_RainCloud", (6.0, 0, 0), parent=root)
    add_sphere("Cloud_1", 0.24, loc=(0, 0, 0), segs=10, rings=8, mat=m_cloud, parent=cloud)
    add_sphere("Cloud_2", 0.19, loc=(-0.20, 0, -0.04), segs=10, rings=8, mat=m_cloud, parent=cloud)
    add_sphere("Cloud_3", 0.18, loc=(0.20, 0, -0.05), segs=10, rings=8, mat=m_cloud, parent=cloud)

    # Prop_GoldChair
    chair = add_empty("Prop_GoldChair", (7.5, 0, 0), parent=root)
    add_box("GoldChair_Seat", (0.68, 0.62, 0.14), loc=(0, 0, 0.44), mat=m_gold, parent=chair, bevel=0.03)
    add_box("GoldChair_Back", (0.68, 0.14, 0.98), loc=(0, 0.26, 0.96), mat=m_gold, parent=chair, bevel=0.03)
    for lx in (-0.28, 0.28):
        for ly in (-0.24, 0.24):
            add_box(f"GoldChair_Leg_{lx}_{ly}", (0.10, 0.10, 0.44), loc=(lx, ly, 0.22), mat=m_gold, parent=chair)

    # Prop_PickupTruck (Tahu Bulat / Sound Horeg!)
    truck = add_empty("Prop_PickupTruck", (10.5, 0, 0), parent=root)
    add_box("Truck_Chassis", (2.8, 1.35, 0.52), loc=(0, 0, 0.55), mat=m_truck, parent=truck, bevel=0.04)
    add_box("Truck_Cab", (1.05, 1.28, 0.85), loc=(0.82, 0, 1.15), mat=m_truck, parent=truck, bevel=0.05)
    add_box("Truck_SpeakerStack", (1.45, 1.18, 1.15), loc=(-0.55, 0, 1.35), mat=m_speaker, parent=truck, bevel=0.03)
    for wy in (-0.68, 0.68):
        for wx in (-0.85, 0.88):
            add_cyl(f"Truck_Wheel_{wx}_{wy}", 0.30, 0.22, loc=(wx, wy, 0.30), rot=(math.pi / 2, 0, 0), verts=14, mat=m_tire, parent=truck)

    # Prop_StandingFan (Lv2 Warkop Ramai)
    fan = add_empty("Prop_StandingFan", (13.0, 0, 0), parent=root)
    m_fan = make_mat("FanBlue", (0.18, 0.62, 0.90), 0.35)
    m_fan_cage = make_mat("FanCage", (0.82, 0.86, 0.92), 0.35, 0.6)
    add_cyl("Fan_Base", 0.28, 0.08, loc=(0, 0, 0.04), verts=14, mat=m_fan, parent=fan)
    add_cyl("Fan_Pole", 0.045, 1.05, loc=(0, 0, 0.56), verts=10, mat=m_fan_cage, parent=fan)
    fan_head = add_empty("Fan_Head", (0, 0, 1.15), parent=fan)
    add_cyl("Fan_Cage", 0.30, 0.14, loc=(0, -0.06, 0), rot=(math.pi / 2, 0, 0), verts=14, mat=m_fan_cage, parent=fan_head)
    add_sphere("Fan_Motor", 0.12, loc=(0, 0.08, 0), segs=10, rings=8, mat=m_fan, parent=fan_head)

    # Prop_RetroTV (Lv2 Warkop Ramai)
    tv = add_empty("Prop_RetroTV", (14.4, 0, 0), parent=root)
    m_tv_body = make_mat("TvBody", (0.28, 0.24, 0.22), 0.55)
    m_tv_scr = make_mat("TvScreen", (0.22, 0.88, 0.42), 0.12, 0.0, (0.26, 0.95, 0.46), 2.4)
    add_box("TV_Cabinet", (0.78, 0.54, 0.62), loc=(0, 0, 0.31), mat=m_tv_body, parent=tv, bevel=0.04)
    add_box("TV_Screen", (0.62, 0.04, 0.46), loc=(0, -0.27, 0.33), mat=m_tv_scr, parent=tv)
    add_cyl("TV_Ant1", 0.015, 0.44, loc=(-0.14, 0, 0.78), rot=(0, -0.4, 0), verts=6, mat=m_fan_cage, parent=tv)
    add_cyl("TV_Ant2", 0.015, 0.44, loc=(0.14, 0, 0.78), rot=(0, 0.4, 0), verts=6, mat=m_fan_cage, parent=tv)

    # Prop_DiscoBall (Lv3 Warkop Sultan)
    disco = add_empty("Prop_DiscoBall", (15.8, 0, 0), parent=root)
    m_disco = make_mat("DiscoChrome", (0.94, 0.96, 1.0), 0.08, 0.98, (0.85, 0.72, 1.0), 1.6)
    add_cyl("Disco_Stem", 0.02, 0.45, loc=(0, 0, 0.35), verts=8, mat=m_fan_cage, parent=disco)
    add_sphere("Disco_Sphere", 0.26, loc=(0, 0, 0.0), segs=12, rings=10, mat=m_disco, parent=disco)

    # Prop_TahuEmas (Rebutan Gorengan Terakhir)
    tahu = add_empty("Prop_TahuEmas", (17.0, 0, 0), parent=root)
    add_cyl("Tahu_Plate", 0.24, 0.04, loc=(0, 0, 0.02), verts=14, mat=m_white, parent=tahu)
    m_tahu_gold = make_mat("TahuGold", (1.0, 0.84, 0.16), 0.15, 0.88, (1.0, 0.76, 0.12), 2.5)
    add_box("Tahu_Cube", (0.28, 0.28, 0.22), loc=(0, 0, 0.16), mat=m_tahu_gold, parent=tahu, bevel=0.05)

    # Prop_CandleDinner (Biro Jodoh Warkop)
    candle = add_empty("Prop_CandleDinner", (18.2, 0, 0), parent=root)
    add_cyl("Candle_Plate", 0.18, 0.03, loc=(0, 0, 0.015), verts=12, mat=m_white, parent=candle)
    add_cyl("Candle_Stick", 0.045, 0.24, loc=(0, 0, 0.14), verts=10, mat=make_mat("CandleRed", (0.94, 0.24, 0.34)), parent=candle)
    add_sphere("Candle_Flame", 0.045, loc=(0, 0, 0.30), scale=(0.75, 0.75, 1.35), segs=8, rings=6, mat=make_mat("CandleFlame", (1.0, 0.78, 0.22), 0.1, 0.0, (1.0, 0.72, 0.15), 5.0), parent=candle)

    # Prop_MotorMatic (Abang Ojol Scooter)
    motor = add_empty("Prop_MotorMatic", (19.8, 0, 0), parent=root)
    m_ojol_g = make_mat("MotorGreen", (0.06, 0.68, 0.30), 0.35, 0.2)
    add_box("Motor_Body", (1.15, 0.42, 0.34), loc=(0, 0, 0.42), mat=m_ojol_g, parent=motor, bevel=0.05)
    add_box("Motor_Front", (0.28, 0.38, 0.62), loc=(0.48, 0, 0.68), rot=(0, -0.22, 0), mat=m_ojol_g, parent=motor, bevel=0.03)
    add_box("Motor_Seat", (0.62, 0.36, 0.12), loc=(-0.18, 0, 0.64), mat=m_speaker, parent=motor, bevel=0.02)
    add_cyl("Motor_WheelF", 0.22, 0.14, loc=(0.48, 0, 0.22), rot=(math.pi / 2, 0, 0), verts=12, mat=m_tire, parent=motor)
    add_cyl("Motor_WheelB", 0.22, 0.14, loc=(-0.48, 0, 0.22), rot=(math.pi / 2, 0, 0), verts=12, mat=m_tire, parent=motor)

    # Prop_Cushion (Lv3 Warkop Sultan plush stool cushions)
    cush = add_empty("Prop_Cushion", (21.6, 0, 0), parent=root)
    add_cyl("Cushion_Pad", 0.25, 0.09, loc=(0, 0, 0.045), verts=14, mat=make_mat("CushionCrimson", (0.78, 0.12, 0.26), 0.72), parent=cush)

    export_glb("warkop_props.glb")


if __name__ == "__main__":
    build_scene_glb()
    build_chars_glb()
    build_props_glb()
    print("[DONE] All Warkop Chaos 3D GLB assets built successfully.")
