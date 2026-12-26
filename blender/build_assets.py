"""
Blender 5.3 headless asset generator for SINGGASANA NUSANTARA 3D (TikTok LIVE).
Produces 3 lightweight, UV-mapped, PBR .glb files in public/assets/models/:
  1. royal_arena.glb      (Punden Berundak Candi 3 tingkat, Gapura Candi Bentar kembar,
                           Singgasana Garuda & Surya Majapahit, Songsong Payung Agung 3 tingkat,
                           Umbul-Umbul merah-emas, Mahkota Jamang beranimasi, 4 Anglo Api Suci)
  2. royal_character.glb  (Prajurit chibi ber-Udeng + toggleable Mahkota Jamang,
                           Jubah Batik Parang Kencana, & Keris Pusaka Luk-5)
  3. gift_props.glb       (Meriam Cetbang bola api, Batu Lahar Gunung Api,
                           Koin Gobog Emas Majapahit, Perisai Mandala Surya)

Run headless:
  blender --background --factory-startup --python blender/build_assets.py
"""

import math
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, metallic=0.0, roughness=0.45, coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_uv_box(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=2.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def set_smooth(obj, auto=True):
    for poly in obj.data.polygons:
        poly.use_smooth = auto


def create_beveled_cylinder(name, radius_bottom, radius_top, depth, vertices, loc, mat, bevel_width=0.05):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
        location=loc,
    )
    obj = bpy.context.active_object
    obj.name = name
    if bevel_width > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_width
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    add_uv_box(obj)
    assign_mat(obj, mat)
    return obj


def create_torus_ring(name, major_r, minor_r, loc, mat, major_seg=32, minor_seg=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    set_smooth(obj, True)
    assign_mat(obj, mat)
    return obj


def create_box(name, size, loc, mat, rot=(0, 0, 0), bevel_width=0.025):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_width > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_width
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    add_uv_box(obj)
    assign_mat(obj, mat)
    return obj


def export_glb(filepath, export_animations=True):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_animations=export_animations,
        export_animation_mode="SCENE",
        export_optimize_animation_size=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[Blender] Exported {filepath} ({size_kb:.1f} KB)")


def build_candi_bentar_half(side_label, x_inner, sign_x, y_pos, mat_terracotta, mat_andesite, mat_gold):
    """Build one half of an iconic Nusantara Candi Bentar split gate."""
    levels = [
        (1.05, 0.72, 0.55, 0.275, mat_andesite),
        (0.92, 0.68, 0.62, 0.86, mat_terracotta),
        (0.84, 0.66, 0.20, 1.27, mat_gold),
        (0.76, 0.62, 0.60, 1.67, mat_terracotta),
        (0.64, 0.56, 0.20, 2.07, mat_andesite),
        (0.54, 0.50, 0.52, 2.43, mat_terracotta),
        (0.40, 0.42, 0.46, 2.92, mat_terracotta),
        (0.28, 0.30, 0.38, 3.34, mat_andesite),
    ]
    for idx, (w, d, h, cz, mat) in enumerate(levels):
        # Inner edge aligned straight vertically; outer edge steps inward as it rises!
        cx = x_inner + sign_x * (w * 0.5)
        create_box(f"CandiBentar_{side_label}_{idx}", (w, d, h), (cx, y_pos, cz), mat, bevel_width=0.02)

    # Golden finial atop each split tower
    fx = x_inner + sign_x * 0.14
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.14, radius2=0.015, depth=0.45, location=(fx, y_pos, 3.75))
    fin = bpy.context.active_object
    fin.name = f"CandiBentarFinial_{side_label}"
    assign_mat(fin, mat_gold)


def build_royal_arena():
    clear_scene()
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 120

    # Nusantara Agung PBR Materials (named for Three.js Nano Banana texture binding)
    mat_andesite = make_pbr_mat("Mat_CandiAndesite", (0.18, 0.14, 0.20), metallic=0.18, roughness=0.42, coat=0.28)
    mat_terracotta = make_pbr_mat("Mat_Terracotta", (0.58, 0.20, 0.12), metallic=0.06, roughness=0.62)
    mat_gold = make_pbr_mat("Mat_BatikGold", (0.95, 0.74, 0.19), metallic=0.92, roughness=0.22, coat=0.32, emission=(0.45, 0.27, 0.02), emission_strength=0.18)
    mat_velvet = make_pbr_mat("Mat_RoyalVelvet", (0.60, 0.06, 0.14), metallic=0.05, roughness=0.76)
    mat_ruby = make_pbr_mat("Mat_RubyGem", (0.95, 0.10, 0.22), metallic=0.15, roughness=0.08, coat=0.9, emission=(0.95, 0.12, 0.26), emission_strength=1.5)
    mat_emerald = make_pbr_mat("Mat_EmeraldGem", (0.12, 0.90, 0.56), metallic=0.15, roughness=0.10, coat=0.9, emission=(0.15, 0.95, 0.55), emission_strength=1.0)
    mat_flame = make_pbr_mat("Mat_FlameGlow", (1.0, 0.62, 0.10), metallic=0.0, roughness=0.38, emission=(1.0, 0.52, 0.06), emission_strength=2.8)

    # Pelataran Candi base floor
    create_beveled_cylinder("ArenaFloor", 10.8, 10.8, 0.44, 36, (0, 0, -0.22), mat_andesite, bevel_width=0.06)
    create_torus_ring("ArenaOuterGoldRing", 6.25, 0.13, (0, 0, 0.07), mat_gold, major_seg=48, minor_seg=8)
    create_torus_ring("ArenaInnerTerracottaRing", 7.85, 0.10, (0, 0, 0.05), mat_terracotta, major_seg=48, minor_seg=6)

    # Punden Berundak Candi 3 Tingkat (summit surface Z = 4.25)
    tiers = [
        ("CandiTier1", 5.75, 4.35, 1.45, 0.725, 4.36, 1.45, 5.20, 0.42),
        ("CandiTier2", 4.15, 2.85, 1.45, 2.15, 2.86, 2.87, 3.62, 1.85),
        ("CandiTier3", 2.65, 1.64, 1.40, 3.55, 1.65, 4.24, 2.25, 3.25),
    ]
    for name, rb, rt, h, cz, ring_r, ring_z, band_r, band_z in tiers:
        create_beveled_cylinder(name, rb, rt, h, 12, (0, 0, cz), mat_andesite, bevel_width=0.07)
        create_torus_ring(f"{name}_TerracottaCornice", band_r, 0.14, (0, 0, band_z), mat_terracotta, major_seg=24, minor_seg=6)
        create_torus_ring(f"{name}_GoldPelipit", ring_r, 0.085, (0, 0, ring_z - 0.03), mat_gold, major_seg=36, minor_seg=8)

    # Sepasang Gapura Candi Bentar Kembar at front stairs (-Y in Blender -> +Z front Three.js)
    build_candi_bentar_half("L", -1.28, -1, -5.45, mat_terracotta, mat_andesite, mat_gold)
    build_candi_bentar_half("R", 1.28, 1, -5.45, mat_terracotta, mat_andesite, mat_gold)

    # Tangga Agung & Karpet Merah-Emas
    for i in range(6):
        t = i / 5.0
        sy = -5.50 + t * 3.82
        sz = 0.25 + t * 3.65
        create_box(f"StairStep_{i}", (1.72, 0.78, 0.24), (0, sy, sz), mat_terracotta, bevel_width=0.03)
        create_box(f"StairCarpet_{i}", (1.20, 0.80, 0.08), (0, sy, sz + 0.12), mat_velvet, bevel_width=0.01)
        create_box(f"StairTrimL_{i}", (0.10, 0.80, 0.09), (-0.65, sy, sz + 0.125), mat_gold, bevel_width=0.01)
        create_box(f"StairTrimR_{i}", (0.10, 0.80, 0.09), (0.65, sy, sz + 0.125), mat_gold, bevel_width=0.01)

    create_box("SummitCarpet", (1.24, 1.88, 0.05), (0, -0.56, 4.27), mat_velvet, bevel_width=0.01)

    # ------------------------------------------------------------------
    # SINGGASANA GARUDA KENCANA (summit Z = 4.25, Y = +0.40 -> Z = -0.40 Three.js)
    # ------------------------------------------------------------------
    ty = 0.40
    tz = 4.25

    create_box("ThronePlinth", (1.82, 1.40, 0.22), (0, ty, tz + 0.11), mat_andesite, bevel_width=0.03)
    create_box("ThronePlinthGold", (1.72, 1.32, 0.10), (0, ty, tz + 0.25), mat_gold, bevel_width=0.02)
    create_box("ThroneSeatFrame", (1.36, 1.06, 0.34), (0, ty, tz + 0.44), mat_gold, bevel_width=0.04)
    create_box("ThroneSeatSongket", (1.08, 0.88, 0.16), (0, ty - 0.04, tz + 0.64), mat_velvet, bevel_width=0.04)

    create_box("ThroneBackFrame", (1.42, 0.26, 1.88), (0, ty + 0.44, tz + 1.36), mat_gold, bevel_width=0.04)
    create_box("ThroneBackSongket", (1.06, 0.14, 1.48), (0, ty + 0.34, tz + 1.32), mat_velvet, bevel_width=0.04)

    # 9 Fanned Golden Garuda Wing Feathers cresting the backrest
    feather_angles = [-0.72, -0.54, -0.36, -0.18, 0.0, 0.18, 0.36, 0.54, 0.72]
    feather_lens = [0.68, 0.88, 1.05, 1.24, 1.46, 1.24, 1.05, 0.88, 0.68]
    for idx, (ang, fl) in enumerate(zip(feather_angles, feather_lens)):
        px = math.sin(ang) * 0.68
        pz = tz + 2.18 + math.cos(ang) * 0.24
        bpy.ops.mesh.primitive_cone_add(
            vertices=4,
            radius1=0.11,
            radius2=0.012,
            depth=fl,
            location=(px, ty + 0.48, pz + fl * 0.30),
            rotation=(0, ang, 0),
        )
        wf = bpy.context.active_object
        wf.name = f"GarudaFeather_{idx}"
        wf.scale = (1.15, 0.42, 1.0)
        assign_mat(wf, mat_gold)

    # Center backrest Mirah Delima ruby
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.18, location=(0, ty + 0.28, tz + 2.22))
    gem = bpy.context.active_object
    gem.name = "GarudaRuby"
    gem.scale = (1.0, 0.45, 1.25)
    assign_mat(gem, mat_ruby)

    # Makara armrests with glowing ruby orbs
    for side, sx in (("L", -0.68), ("R", 0.68)):
        create_box(f"ThroneArm_{side}", (0.24, 1.04, 0.58), (sx, ty - 0.02, tz + 0.76), mat_gold, bevel_width=0.04)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.135, location=(sx, ty - 0.48, tz + 1.12))
        orb = bpy.context.active_object
        orb.name = f"MakaraRuby_{side}"
        assign_mat(orb, mat_ruby)

    # Sepasang Payung Agung Bertingkat (Songsong Kencana)
    for side, sx in (("L", -1.36), ("R", 1.36)):
        create_beveled_cylinder(f"SongsongPole_{side}", 0.06, 0.045, 3.35, 8, (sx, ty + 0.42, tz + 1.68), mat_gold, bevel_width=0.01)
        for lvl, (rad, ht, zoff) in enumerate([(0.64, 0.28, 2.55), (0.48, 0.26, 2.95), (0.32, 0.24, 3.32)]):
            create_beveled_cylinder(f"SongsongTier_{side}_{lvl}", rad, 0.06, ht, 12, (sx, ty + 0.42, tz + zoff), mat_velvet if lvl != 1 else mat_gold, bevel_width=0.01)
            create_torus_ring(f"SongsongRim_{side}_{lvl}", rad, 0.028, (sx, ty + 0.42, tz + zoff - ht * 0.42), mat_gold, major_seg=20, minor_seg=5)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.09, location=(sx, ty + 0.42, tz + 3.55))
        fin = bpy.context.active_object
        fin.name = f"SongsongFinial_{side}"
        assign_mat(fin, mat_gold)

    # Sepasang Umbul-Umbul Merah-Emas Nusantara
    for side, ux in (("L", -2.18), ("R", 2.18)):
        create_beveled_cylinder(f"UmbulPole_{side}", 0.045, 0.03, 3.8, 6, (ux, ty + 0.78, tz + 1.3), mat_gold, bevel_width=0.005)
        create_box(f"UmbulCloth_{side}", (0.42, 0.05, 2.1), (ux * 0.96, ty + 0.80, tz + 2.1), mat_velvet, bevel_width=0.01)
        create_box(f"UmbulTrim_{side}", (0.46, 0.06, 0.14), (ux * 0.96, ty + 0.80, tz + 1.05), mat_gold, bevel_width=0.01)

    # ------------------------------------------------------------------
    # ANIMATED SURYA MAJAPAHIT MANDALA (8-ray golden sun behind throne)
    # ------------------------------------------------------------------
    surya_root = bpy.data.objects.new("SuryaMandala", None)
    surya_root.location = (0, ty + 0.82, tz + 1.85)
    scene.collection.objects.link(surya_root)

    sring = create_torus_ring("SuryaRing", 1.52, 0.085, (0, 0, 0), mat_gold, major_seg=36, minor_seg=8, rot=(math.pi / 2, 0, 0))
    sring.parent = surya_root
    for i in range(16):
        a = (i / 16.0) * math.tau
        is_major = i % 2 == 0
        bpy.ops.mesh.primitive_cone_add(
            vertices=4,
            radius1=0.11 if is_major else 0.065,
            radius2=0.012,
            depth=0.72 if is_major else 0.42,
            location=(math.cos(a) * (1.82 if is_major else 1.70), 0, math.sin(a) * (1.82 if is_major else 1.70)),
            rotation=(0, math.pi / 2 - a, 0),
        )
        ray = bpy.context.active_object
        ray.name = f"SuryaRay_{i}"
        assign_mat(ray, mat_gold if is_major else mat_terracotta)
        ray.parent = surya_root

    surya_root.rotation_euler = (0, 0, 0)
    surya_root.keyframe_insert(data_path="rotation_euler", frame=1)
    surya_root.rotation_euler = (0, math.tau, 0)
    surya_root.keyframe_insert(data_path="rotation_euler", frame=120)

    # ------------------------------------------------------------------
    # ANIMATED MAHKOTA JAMANG KENCANA (hovering above throne)
    # ------------------------------------------------------------------
    crown_root = bpy.data.objects.new("MahkotaJamang", None)
    crown_root.location = (0, 0.0, tz + 3.12)
    scene.collection.objects.link(crown_root)

    band = create_torus_ring("JamangBand", 0.50, 0.115, (0, 0, 0), mat_gold, major_seg=24, minor_seg=8)
    band.parent = crown_root
    inner_dome = create_beveled_cylinder("JamangTop", 0.42, 0.18, 0.42, 12, (0, 0, 0.24), mat_velvet, bevel_width=0.03)
    inner_dome.parent = crown_root
    for i in range(8):
        a = (i / 8.0) * math.tau
        bpy.ops.mesh.primitive_cone_add(
            vertices=4,
            radius1=0.14,
            radius2=0.015,
            depth=0.52 if i % 2 == 0 else 0.34,
            location=(math.cos(a) * 0.48, math.sin(a) * 0.48, 0.28),
        )
        pt = bpy.context.active_object
        pt.name = f"JamangPt_{i}"
        assign_mat(pt, mat_gold)
        pt.parent = crown_root

        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.075, location=(math.cos(a) * 0.54, math.sin(a) * 0.54, 0.04))
        cgem = bpy.context.active_object
        cgem.name = f"JamangGem_{i}"
        assign_mat(cgem, mat_ruby if i % 2 == 0 else mat_emerald)
        cgem.parent = crown_root

    for frame, z_off, yaw in [(1, 0.0, 0.0), (60, 0.22, math.pi), (120, 0.0, math.tau)]:
        crown_root.location = (0, 0.0, tz + 3.12 + z_off)
        crown_root.rotation_euler = (0, 0, yaw)
        crown_root.keyframe_insert(data_path="location", frame=frame)
        crown_root.keyframe_insert(data_path="rotation_euler", frame=frame)

    # ------------------------------------------------------------------
    # 4 TUGU ANGLO API SUCI CANDI (animated sacred flames)
    # ------------------------------------------------------------------
    brazier_positions = [(-4.9, -4.1), (4.9, -4.1), (-4.9, 4.1), (4.9, 4.1)]
    for idx, (bx, by) in enumerate(brazier_positions):
        create_box(f"AngloBase_{idx}", (0.95, 0.95, 0.55), (bx, by, 0.275), mat_andesite, bevel_width=0.03)
        create_box(f"AngloBody_{idx}", (0.68, 0.68, 2.25), (bx, by, 1.65), mat_terracotta, bevel_width=0.03)
        create_box(f"AngloCollar_{idx}", (0.86, 0.86, 0.22), (bx, by, 2.86), mat_gold, bevel_width=0.02)
        create_beveled_cylinder(f"AngloBowl_{idx}", 0.34, 0.56, 0.42, 8, (bx, by, 3.18), mat_andesite, bevel_width=0.02)
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.35, radius2=0.02, depth=1.08, location=(bx, by, 3.82))
        flame = bpy.context.active_object
        flame.name = f"ApiSuci_{idx}"
        assign_mat(flame, mat_flame)
        for frame, sc in [(1, (1.0, 1.0, 1.0)), (30 + idx * 5, (1.16, 1.16, 1.35)), (65, (0.9, 0.9, 0.86)), (120, (1.0, 1.0, 1.0))]:
            flame.scale = sc
            flame.keyframe_insert(data_path="scale", frame=min(120, frame))

    export_glb(os.path.join(OUT_DIR, "royal_arena.glb"), export_animations=True)


def build_royal_character():
    clear_scene()
    mat_tunic = make_pbr_mat("Mat_CharTunic", (0.25, 0.65, 0.98), metallic=0.14, roughness=0.40, coat=0.22)
    mat_skin = make_pbr_mat("Mat_CharSkin", (0.92, 0.72, 0.56), metallic=0.0, roughness=0.58)
    mat_eye = make_pbr_mat("Mat_CharEye", (0.05, 0.04, 0.08), metallic=0.1, roughness=0.08, coat=0.8)
    mat_udeng = make_pbr_mat("Mat_Udeng", (0.52, 0.14, 0.12), metallic=0.05, roughness=0.72)
    mat_gold = make_pbr_mat("Mat_BatikGold", (0.95, 0.74, 0.19), metallic=0.92, roughness=0.22, coat=0.3, emission=(0.4, 0.25, 0.02), emission_strength=0.16)
    mat_velvet = make_pbr_mat("Mat_RoyalVelvet", (0.68, 0.06, 0.16), metallic=0.05, roughness=0.72)
    mat_ruby = make_pbr_mat("Mat_RubyGem", (0.98, 0.12, 0.24), metallic=0.15, roughness=0.08, emission=(1.0, 0.15, 0.28), emission_strength=1.5)

    root = bpy.data.objects.new("CharacterRoot", None)
    bpy.context.scene.collection.objects.link(root)

    body = create_beveled_cylinder("TunicBody", 0.39, 0.31, 0.78, 12, (0, 0, 0.84), mat_tunic, bevel_width=0.06)
    set_smooth(body, True)
    body.parent = root

    belt = create_torus_ring("GoldBelt", 0.355, 0.06, (0, 0, 0.62), mat_gold, major_seg=18, minor_seg=6)
    belt.parent = root

    head_group = bpy.data.objects.new("HeadGroup", None)
    head_group.location = (0, 0, 1.46)
    bpy.context.scene.collection.objects.link(head_group)
    head_group.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.33, location=(0, 0, 0))
    head = bpy.context.active_object
    head.name = "HeadMesh"
    set_smooth(head, True)
    assign_mat(head, mat_skin)
    head.parent = head_group

    # Udeng / Iket Kepala Nusantara (always visible for authentic local warrior look)
    udeng_band = create_torus_ring("UdengBand", 0.30, 0.065, (0, 0, 0.13), mat_udeng, major_seg=18, minor_seg=6)
    udeng_band.parent = head_group
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.11, radius2=0.02, depth=0.20, location=(0, -0.25, 0.24), rotation=(math.radians(-18), 0, 0))
    udeng_fold = bpy.context.active_object
    udeng_fold.name = "UdengFold"
    assign_mat(udeng_fold, mat_udeng)
    udeng_fold.parent = head_group

    for side, ex in (("L", -0.11), ("R", 0.11)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.055, location=(ex, -0.29, 0.02))
        eye = bpy.context.active_object
        eye.name = f"Eye_{side}"
        assign_mat(eye, mat_eye)
        eye.parent = head_group

    # Toggleable Mahkota Jamang Kencana + Sumping (shown when reigning as King)
    king_crown = bpy.data.objects.new("KingCrown", None)
    king_crown.location = (0, 0, 0.24)
    bpy.context.scene.collection.objects.link(king_crown)
    king_crown.parent = head_group

    kband = create_torus_ring("JamangBand", 0.27, 0.055, (0, 0, 0), mat_gold, major_seg=18, minor_seg=6)
    kband.parent = king_crown
    for i in range(7):
        a = (i / 7.0) * math.tau
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.08, radius2=0.01, depth=0.28 if i == 0 else 0.20, location=(math.cos(a) * 0.25, math.sin(a) * 0.25, 0.15))
        sp = bpy.context.active_object
        sp.name = f"JamangPt_{i}"
        assign_mat(sp, mat_gold)
        sp.parent = king_crown
    # Winged Sumping ear-guards
    for side, sx in (("L", -0.34), ("R", 0.34)):
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.10, radius2=0.015, depth=0.34, location=(sx, 0.02, -0.02), rotation=(0, -math.radians(38 if side == "L" else -38), 0))
        smp = bpy.context.active_object
        smp.name = f"Sumping_{side}"
        assign_mat(smp, mat_gold)
        smp.parent = king_crown

    # Pivoted arms
    for side, sx in (("L", -0.42), ("R", 0.42)):
        arm_pivot = bpy.data.objects.new(f"Arm{side}", None)
        arm_pivot.location = (sx, 0, 1.12)
        bpy.context.scene.collection.objects.link(arm_pivot)
        arm_pivot.parent = root

        arm_mesh = create_beveled_cylinder(f"ArmMesh_{side}", 0.10, 0.11, 0.50, 8, (0, 0, -0.22), mat_tunic, bevel_width=0.03)
        set_smooth(arm_mesh, True)
        arm_mesh.parent = arm_pivot

        if side == "R":
            # Toggleable KERIS PUSAKA LUK-5 BERPAMOR EMAS
            keris = bpy.data.objects.new("RoyalScepter", None)
            keris.location = (0, -0.20, -0.42)
            keris.rotation_euler = (math.radians(62), 0, 0)
            bpy.context.scene.collection.objects.link(keris)
            keris.parent = arm_pivot

            # Hulu (grip) & Ganja (asymmetric wide crossguard)
            hulu = create_beveled_cylinder("KerisHulu", 0.055, 0.045, 0.24, 8, (0, 0, -0.05), mat_gold, bevel_width=0.01)
            hulu.parent = keris
            ganja = create_box("KerisGanja", (0.28, 0.06, 0.06), (0.04, 0, 0.09), mat_gold, bevel_width=0.01)
            ganja.parent = keris

            # 5 serpentine Luk blade segments tapering to a glowing ruby-gold tip
            luk_offsets = [0.0, 0.065, -0.065, 0.055, -0.045]
            for li, xoff in enumerate(luk_offsets):
                z_seg = 0.22 + li * 0.17
                next_x = luk_offsets[li + 1] if li + 1 < len(luk_offsets) else 0.0
                tilt = math.atan2(next_x - xoff, 0.17)
                w = max(0.03, 0.11 - li * 0.018)
                seg = create_box(f"KerisLuk_{li}", (w, 0.025, 0.19), ((xoff + next_x) * 0.5, 0, z_seg), mat_gold, rot=(0, tilt, 0), bevel_width=0.005)
                seg.parent = keris

            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.07, location=(0, 0, 1.07))
            tip_glow = bpy.context.active_object
            tip_glow.name = "KerisAura"
            assign_mat(tip_glow, mat_ruby)
            tip_glow.parent = keris

    # Pivoted legs
    for side, lx in (("L", -0.17), ("R", 0.17)):
        leg_pivot = bpy.data.objects.new(f"Leg{side}", None)
        leg_pivot.location = (lx, 0, 0.50)
        bpy.context.scene.collection.objects.link(leg_pivot)
        leg_pivot.parent = root

        leg_mesh = create_beveled_cylinder(f"LegMesh_{side}", 0.11, 0.12, 0.48, 8, (0, 0, -0.25), mat_velvet, bevel_width=0.03)
        set_smooth(leg_mesh, True)
        leg_mesh.parent = leg_pivot

    # Toggleable Jubah Agung Batik Parang Kencana
    cape_pivot = bpy.data.objects.new("RoyalCape", None)
    cape_pivot.location = (0, 0.25, 1.18)
    bpy.context.scene.collection.objects.link(cape_pivot)
    cape_pivot.parent = root

    cape_body = create_box("CapeBatik", (0.76, 0.06, 1.02), (0, 0.14, -0.48), mat_gold, rot=(math.radians(16), 0, 0), bevel_width=0.015)
    cape_body.parent = cape_pivot
    cape_trim = create_box("CapeMaroonTrim", (0.80, 0.08, 0.12), (0, 0.29, -0.96), mat_velvet, rot=(math.radians(16), 0, 0), bevel_width=0.01)
    cape_trim.parent = cape_pivot

    export_glb(os.path.join(OUT_DIR, "royal_character.glb"), export_animations=False)


def build_gift_props():
    clear_scene()
    mat_bronze = make_pbr_mat("Mat_CetbangBronze", (0.16, 0.12, 0.10), metallic=0.88, roughness=0.30)
    mat_gold = make_pbr_mat("Mat_BatikGold", (0.98, 0.78, 0.22), metallic=0.95, roughness=0.16, coat=0.35, emission=(0.45, 0.28, 0.02), emission_strength=0.25)
    mat_fuse = make_pbr_mat("Mat_FuseGlow", (1.0, 0.30, 0.10), metallic=0.0, roughness=0.3, emission=(1.0, 0.28, 0.06), emission_strength=3.2)
    mat_magma = make_pbr_mat("Mat_LaharMagma", (0.92, 0.30, 0.06), metallic=0.25, roughness=0.38, emission=(1.0, 0.44, 0.06), emission_strength=1.9)

    # PropBomb -> Meriam Cetbang Bola Api
    bomb = bpy.data.objects.new("PropBomb", None)
    bpy.context.scene.collection.objects.link(bomb)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.35, location=(0, 0, 0))
    bs = bpy.context.active_object
    bs.name = "CetbangBody"
    set_smooth(bs, True)
    assign_mat(bs, mat_bronze)
    bs.parent = bomb
    bb = create_torus_ring("CetbangBand", 0.36, 0.045, (0, 0, 0), mat_gold, major_seg=20, minor_seg=6)
    bb.parent = bomb
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.12, location=(0, 0, 0.46))
    spark = bpy.context.active_object
    spark.name = "CetbangFlame"
    assign_mat(spark, mat_fuse)
    spark.parent = bomb

    # PropMeteor -> Batu Lahar Gunung Api
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.44, location=(0, 0, 0))
    meteor = bpy.context.active_object
    meteor.name = "PropMeteor"
    for v in meteor.data.vertices:
        n = 0.82 + 0.34 * abs(math.sin(v.co.x * 5.4 + v.co.y * 3.9 + v.co.z * 7.1))
        v.co *= n
    assign_mat(meteor, mat_magma)

    # PropCoin -> Koin Gobog Emas Majapahit
    coin = bpy.data.objects.new("PropCoin", None)
    bpy.context.scene.collection.objects.link(coin)
    disc = create_beveled_cylinder("GobogDisc", 0.37, 0.37, 0.09, 20, (0, 0, 0), mat_gold, bevel_width=0.02)
    disc.parent = coin
    ring = create_torus_ring("GobogRim", 0.34, 0.04, (0, 0, 0), mat_gold, major_seg=20, minor_seg=6)
    ring.parent = coin
    sq = create_box("GobogSquare", (0.20, 0.20, 0.12), (0, 0, 0), mat_bronze, bevel_width=0.01)
    sq.parent = coin

    # PropShield -> Perisai Mandala Surya
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, 0))
    shield = bpy.context.active_object
    shield.name = "PropShield"
    mat_shield = make_pbr_mat("Mat_ShieldSurya", (1.0, 0.82, 0.25), metallic=0.65, roughness=0.15, emission=(1.0, 0.72, 0.12), emission_strength=0.95)
    assign_mat(shield, mat_shield)

    export_glb(os.path.join(OUT_DIR, "gift_props.glb"), export_animations=False)


if __name__ == "__main__":
    build_royal_arena()
    build_royal_character()
    build_gift_props()
    print("[Blender] All SINGGASANA NUSANTARA 3D GLB assets generated successfully.")
