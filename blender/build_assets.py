"""
Blender 5.3 headless asset generator for TAHTA SULTAN 3D (TikTok LIVE).
Produces 3 lightweight, UV-mapped, PBR .glb files in public/assets/models/:
  1. royal_arena.glb      (3-tier obsidian-gold ziggurat, crimson carpet, winged throne,
                           spinning jeweled crown, sunburst halo, 4 animated braziers)
  2. royal_character.glb  (lightweight chibi challenger + toggleable King crown, cape, scepter)
  3. gift_props.glb       (PropBomb, PropMeteor, PropCoin, PropShield)

Run headless:
  blender --background --factory-startup --python blender/build_assets.py
"""

import math
import os
import bpy
from mathutils import Vector, Euler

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
    # Lightweight smart/box UV mapping via bmesh cube projection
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


def create_beveled_cylinder(name, radius_bottom, radius_top, depth, vertices, loc, mat, bevel_width=0.06):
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


def create_box(name, size, loc, mat, rot=(0, 0, 0), bevel_width=0.03):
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


def build_royal_arena():
    clear_scene()
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 120

    # Materials (named cleanly so Three.js can bind Nano Banana textures at runtime)
    mat_obsidian = make_pbr_mat("Mat_ObsidianMarble", (0.14, 0.09, 0.24), metallic=0.28, roughness=0.30, coat=0.45)
    mat_obsidian_dark = make_pbr_mat("Mat_ObsidianFloor", (0.09, 0.06, 0.16), metallic=0.25, roughness=0.38, coat=0.35)
    mat_gold = make_pbr_mat("Mat_RoyalGold", (0.95, 0.74, 0.19), metallic=0.92, roughness=0.22, coat=0.3, emission=(0.45, 0.28, 0.02), emission_strength=0.18)
    mat_velvet = make_pbr_mat("Mat_RoyalVelvet", (0.62, 0.06, 0.16), metallic=0.05, roughness=0.78)
    mat_ruby = make_pbr_mat("Mat_RubyGem", (0.95, 0.10, 0.25), metallic=0.15, roughness=0.08, coat=0.9, emission=(0.95, 0.12, 0.28), emission_strength=1.4)
    mat_emerald = make_pbr_mat("Mat_EmeraldGem", (0.12, 0.90, 0.56), metallic=0.15, roughness=0.10, coat=0.9, emission=(0.15, 0.95, 0.55), emission_strength=1.0)
    mat_flame = make_pbr_mat("Mat_FlameGlow", (1.0, 0.62, 0.12), metallic=0.0, roughness=0.4, emission=(1.0, 0.55, 0.08), emission_strength=2.6)

    # Note coordinate conversion: Blender (X, Y, Z) -> glTF/Three.js (X, Z, -Y)
    # So front facing camera (+Z in Three.js) is -Y in Blender. Back (+Z back) is +Y in Blender.

    # Base circular arena floor
    create_beveled_cylinder("ArenaFloor", 10.6, 10.6, 0.44, 36, (0, 0, -0.22), mat_obsidian_dark, bevel_width=0.06)
    create_torus_ring("ArenaOuterGoldRing", 6.2, 0.14, (0, 0, 0.07), mat_gold, major_seg=48, minor_seg=8)
    create_torus_ring("ArenaInnerGoldRing", 8.4, 0.07, (0, 0, 0.04), mat_gold, major_seg=48, minor_seg=6)

    # 3-Tier 12-sided Beveled Obsidian-Gold Ziggurat (summit surface Z = 4.25)
    tiers = [
        ("ZigguratTier1", 5.75, 4.35, 1.45, 0.725, 4.36, 1.45),
        ("ZigguratTier2", 4.15, 2.85, 1.45, 2.15, 2.86, 2.87),
        ("ZigguratTier3", 2.65, 1.62, 1.40, 3.55, 1.63, 4.24),
    ]
    for name, rb, rt, h, cz, ring_r, ring_z in tiers:
        create_beveled_cylinder(name, rb, rt, h, 12, (0, 0, cz), mat_obsidian, bevel_width=0.08)
        create_torus_ring(f"{name}_GoldTrim", ring_r, 0.085, (0, 0, ring_z - 0.03), mat_gold, major_seg=36, minor_seg=8)

    # Grand front crimson velvet & gold-trimmed carpet stairs (-Y in Blender -> +Z in Three.js)
    for i in range(6):
        t = i / 5.0
        sy = -5.55 + t * 3.85
        sz = 0.25 + t * 3.65
        create_box(f"StairStep_{i}", (1.65, 0.78, 0.24), (0, sy, sz), mat_obsidian, bevel_width=0.03)
        create_box(f"StairCarpet_{i}", (1.18, 0.80, 0.08), (0, sy, sz + 0.12), mat_velvet, bevel_width=0.01)
        create_box(f"StairTrimL_{i}", (0.10, 0.80, 0.09), (-0.64, sy, sz + 0.125), mat_gold, bevel_width=0.01)
        create_box(f"StairTrimR_{i}", (0.10, 0.80, 0.09), (0.64, sy, sz + 0.125), mat_gold, bevel_width=0.01)

    # Summit platform carpet runner
    create_box("SummitCarpet", (1.22, 1.85, 0.05), (0, -0.58, 4.27), mat_velvet, bevel_width=0.01)

    # ------------------------------------------------------------------
    # GRAND WINGED SULTAN THRONE (at summit Z=4.25, Y=+0.38 -> Z=-0.38 Three.js)
    # ------------------------------------------------------------------
    ty = 0.40
    tz = 4.25

    # Throne stepped dais
    create_box("ThronePlinth", (1.75, 1.35, 0.22), (0, ty, tz + 0.11), mat_gold, bevel_width=0.03)
    # Seat & crimson tufted cushion
    create_box("ThroneSeatFrame", (1.35, 1.05, 0.34), (0, ty, tz + 0.38), mat_gold, bevel_width=0.04)
    create_box("ThroneSeatCushion", (1.08, 0.88, 0.16), (0, ty - 0.04, tz + 0.58), mat_velvet, bevel_width=0.04)

    # Tall regal backrest + velvet inner panel
    create_box("ThroneBackFrame", (1.38, 0.26, 1.85), (0, ty + 0.44, tz + 1.30), mat_gold, bevel_width=0.04)
    create_box("ThroneBackVelvet", (1.02, 0.14, 1.48), (0, ty + 0.34, tz + 1.28), mat_velvet, bevel_width=0.04)

    # 7 fanned golden sunburst / sword spires cresting the throne backrest
    spire_angles = [-0.52, -0.34, -0.17, 0.0, 0.17, 0.34, 0.52]
    spire_heights = [0.75, 0.96, 1.15, 1.42, 1.15, 0.96, 0.75]
    for idx, (ang, sh) in enumerate(zip(spire_angles, spire_heights)):
        px = math.sin(ang) * 0.62
        pz = tz + 2.15 + math.cos(ang) * 0.22
        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=0.10,
            radius2=0.01,
            depth=sh,
            location=(px, ty + 0.48, pz + sh * 0.32),
            rotation=(0, ang, 0),
        )
        sp = bpy.context.active_object
        sp.name = f"ThroneSpire_{idx}"
        assign_mat(sp, mat_gold)

    # Center backrest ruby gem
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.16, location=(0, ty + 0.30, tz + 2.18))
    gem = bpy.context.active_object
    gem.name = "ThroneBackRuby"
    gem.scale = (1.0, 0.5, 1.2)
    assign_mat(gem, mat_ruby)

    # Curved royal armrests topped with ruby spheres
    for side, sx in (("L", -0.68), ("R", 0.68)):
        create_box(f"ThroneArm_{side}", (0.24, 1.02, 0.58), (sx, ty - 0.02, tz + 0.72), mat_gold, bevel_width=0.04)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.13, location=(sx, ty - 0.46, tz + 1.06))
        orb = bpy.context.active_object
        orb.name = f"ThroneArmGem_{side}"
        assign_mat(orb, mat_ruby)

    # 2 Flanking Golden Royal Banner Pillars behind the throne
    for side, px in (("L", -1.28), ("R", 1.28)):
        create_beveled_cylinder(f"BannerPillar_{side}", 0.14, 0.11, 2.75, 10, (px, ty + 0.46, tz + 1.38), mat_gold, bevel_width=0.02)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.19, location=(px, ty + 0.46, tz + 2.86))
        finial = bpy.context.active_object
        finial.name = f"BannerFinial_{side}"
        assign_mat(finial, mat_emerald)
        create_box(f"RoyalBanner_{side}", (0.56, 0.06, 1.65), (px * 1.18, ty + 0.50, tz + 1.75), mat_velvet, bevel_width=0.01)
        create_box(f"RoyalBannerHem_{side}", (0.60, 0.08, 0.12), (px * 1.18, ty + 0.50, tz + 0.90), mat_gold, bevel_width=0.01)

    # ------------------------------------------------------------------
    # ANIMATED SUNBURST HALO (behind throne, slowly rotating & pulsing)
    # ------------------------------------------------------------------
    halo_empty = bpy.data.objects.new("SunburstHalo", None)
    halo_empty.location = (0, ty + 0.78, tz + 1.75)
    scene.collection.objects.link(halo_empty)

    halo_ring = create_torus_ring("HaloRing", 1.48, 0.075, (0, 0, 0), mat_gold, major_seg=36, minor_seg=8, rot=(math.pi / 2, 0, 0))
    halo_ring.parent = halo_empty
    for i in range(12):
        a = (i / 12.0) * math.tau
        bpy.ops.mesh.primitive_cone_add(
            vertices=4,
            radius1=0.08,
            radius2=0.01,
            depth=0.58 if i % 2 == 0 else 0.34,
            location=(math.cos(a) * 1.72, 0, math.sin(a) * 1.72),
            rotation=(0, math.pi / 2 - a, 0),
        )
        ray = bpy.context.active_object
        ray.name = f"HaloRay_{i}"
        assign_mat(ray, mat_gold)
        ray.parent = halo_empty

    halo_empty.rotation_euler = (0, 0, 0)
    halo_empty.keyframe_insert(data_path="rotation_euler", frame=1)
    halo_empty.rotation_euler = (0, math.tau, 0)
    halo_empty.keyframe_insert(data_path="rotation_euler", frame=120)

    # ------------------------------------------------------------------
    # ANIMATED IMPERIAL CROWN (hovering above throne, spinning 360 + bob)
    # ------------------------------------------------------------------
    crown_root = bpy.data.objects.new("ImperialCrown", None)
    crown_root.location = (0, 0.0, tz + 3.05)
    scene.collection.objects.link(crown_root)

    band = create_torus_ring("CrownBand", 0.50, 0.11, (0, 0, 0), mat_gold, major_seg=24, minor_seg=8)
    band.parent = crown_root
    for i in range(8):
        a = (i / 8.0) * math.tau
        bpy.ops.mesh.primitive_cone_add(
            vertices=4,
            radius1=0.14,
            radius2=0.015,
            depth=0.46,
            location=(math.cos(a) * 0.48, math.sin(a) * 0.48, 0.28),
        )
        pt = bpy.context.active_object
        pt.name = f"CrownPoint_{i}"
        assign_mat(pt, mat_gold)
        pt.parent = crown_root

        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=1,
            radius=0.075,
            location=(math.cos(a) * 0.54, math.sin(a) * 0.54, 0.04),
        )
        cgem = bpy.context.active_object
        cgem.name = f"CrownGem_{i}"
        assign_mat(cgem, mat_ruby if i % 2 == 0 else mat_emerald)
        cgem.parent = crown_root

    # Crown keyframe loop: smooth spin + vertical bob
    for frame, z_off, yaw in [(1, 0.0, 0.0), (60, 0.22, math.pi), (120, 0.0, math.tau)]:
        crown_root.location = (0, 0.0, tz + 3.05 + z_off)
        crown_root.rotation_euler = (0, 0, yaw)
        crown_root.keyframe_insert(data_path="location", frame=frame)
        crown_root.keyframe_insert(data_path="rotation_euler", frame=frame)

    # ------------------------------------------------------------------
    # 4 ORNATE ROYAL BRAZIER PILLARS (around perimeter, animated flames)
    # ------------------------------------------------------------------
    brazier_positions = [(-4.9, -4.1), (4.9, -4.1), (-4.9, 4.1), (4.9, 4.1)]
    for idx, (bx, by) in enumerate(brazier_positions):
        create_beveled_cylinder(f"BrazierPillar_{idx}", 0.46, 0.34, 3.0, 8, (bx, by, 1.5), mat_obsidian, bevel_width=0.04)
        create_torus_ring(f"BrazierRim_{idx}", 0.44, 0.08, (bx, by, 3.02), mat_gold, major_seg=18, minor_seg=6)
        create_beveled_cylinder(f"BrazierBowl_{idx}", 0.32, 0.54, 0.42, 10, (bx, by, 3.22), mat_gold, bevel_width=0.03)
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.34, radius2=0.02, depth=1.05, location=(bx, by, 3.85))
        flame = bpy.context.active_object
        flame.name = f"BrazierFlame_{idx}"
        assign_mat(flame, mat_flame)
        for frame, sc in [(1, (1.0, 1.0, 1.0)), (30 + idx * 5, (1.16, 1.16, 1.32)), (65, (0.9, 0.9, 0.88)), (120, (1.0, 1.0, 1.0))]:
            flame.scale = sc
            flame.keyframe_insert(data_path="scale", frame=min(120, frame))

    export_glb(os.path.join(OUT_DIR, "royal_arena.glb"), export_animations=True)


def build_royal_character():
    clear_scene()
    mat_tunic = make_pbr_mat("Mat_CharTunic", (0.25, 0.65, 0.98), metallic=0.15, roughness=0.38, coat=0.25)
    mat_skin = make_pbr_mat("Mat_CharSkin", (1.0, 0.86, 0.72), metallic=0.0, roughness=0.58)
    mat_eye = make_pbr_mat("Mat_CharEye", (0.05, 0.04, 0.08), metallic=0.1, roughness=0.08, coat=0.8)
    mat_gold = make_pbr_mat("Mat_RoyalGold", (0.95, 0.74, 0.19), metallic=0.92, roughness=0.22, coat=0.3, emission=(0.4, 0.25, 0.02), emission_strength=0.16)
    mat_velvet = make_pbr_mat("Mat_RoyalVelvet", (0.72, 0.06, 0.18), metallic=0.05, roughness=0.72)
    mat_ruby = make_pbr_mat("Mat_RubyGem", (0.98, 0.12, 0.26), metallic=0.1, roughness=0.08, emission=(1.0, 0.15, 0.30), emission_strength=1.5)

    root = bpy.data.objects.new("CharacterRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # Tunic body (center Z=0.86)
    body = create_beveled_cylinder("TunicBody", 0.39, 0.31, 0.78, 12, (0, 0, 0.84), mat_tunic, bevel_width=0.06)
    set_smooth(body, True)
    body.parent = root

    belt = create_torus_ring("GoldBelt", 0.355, 0.055, (0, 0, 0.62), mat_gold, major_seg=18, minor_seg=6)
    belt.parent = root

    # Head group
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

    # Expressive eyes facing front (-Y in Blender -> +Z in Three.js)
    for side, ex in (("L", -0.11), ("R", 0.11)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.055, location=(ex, -0.29, 0.03))
        eye = bpy.context.active_object
        eye.name = f"Eye_{side}"
        assign_mat(eye, mat_eye)
        eye.parent = head_group

    # Toggleable King Crown
    king_crown = bpy.data.objects.new("KingCrown", None)
    king_crown.location = (0, 0, 0.28)
    bpy.context.scene.collection.objects.link(king_crown)
    king_crown.parent = head_group

    kband = create_torus_ring("KingCrownBand", 0.24, 0.05, (0, 0, 0), mat_gold, major_seg=16, minor_seg=6)
    kband.parent = king_crown
    for i in range(5):
        a = (i / 5.0) * math.tau
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.075, radius2=0.01, depth=0.22, location=(math.cos(a) * 0.22, math.sin(a) * 0.22, 0.14))
        sp = bpy.context.active_object
        sp.name = f"KingCrownPt_{i}"
        assign_mat(sp, mat_gold)
        sp.parent = king_crown

    # Pivoted arms (origin at shoulder so Three.js X-rotation swings naturally)
    for side, sx in (("L", -0.42), ("R", 0.42)):
        arm_pivot = bpy.data.objects.new(f"Arm{side}", None)
        arm_pivot.location = (sx, 0, 1.12)
        bpy.context.scene.collection.objects.link(arm_pivot)
        arm_pivot.parent = root

        arm_mesh = create_beveled_cylinder(f"ArmMesh_{side}", 0.10, 0.11, 0.50, 8, (0, 0, -0.22), mat_tunic, bevel_width=0.03)
        set_smooth(arm_mesh, True)
        arm_mesh.parent = arm_pivot

        if side == "R":
            # Toggleable Royal Scepter held in right hand
            scepter = bpy.data.objects.new("RoyalScepter", None)
            scepter.location = (0, -0.18, -0.42)
            scepter.rotation_euler = (math.radians(60), 0, 0)
            bpy.context.scene.collection.objects.link(scepter)
            scepter.parent = arm_pivot

            shaft = create_beveled_cylinder("ScepterShaft", 0.035, 0.035, 1.15, 8, (0, 0, 0.35), mat_gold, bevel_width=0.01)
            shaft.parent = scepter
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11, location=(0, 0, 0.96))
            sg = bpy.context.active_object
            sg.name = "ScepterRuby"
            assign_mat(sg, mat_ruby)
            sg.parent = scepter

    # Pivoted legs (origin at hip)
    for side, lx in (("L", -0.17), ("R", 0.17)):
        leg_pivot = bpy.data.objects.new(f"Leg{side}", None)
        leg_pivot.location = (lx, 0, 0.50)
        bpy.context.scene.collection.objects.link(leg_pivot)
        leg_pivot.parent = root

        leg_mesh = create_beveled_cylinder(f"LegMesh_{side}", 0.11, 0.12, 0.48, 8, (0, 0, -0.25), mat_gold, bevel_width=0.03)
        set_smooth(leg_mesh, True)
        leg_mesh.parent = leg_pivot

    # Toggleable Royal Cape pivoted at upper back (+Y in Blender -> -Z in Three.js)
    cape_pivot = bpy.data.objects.new("RoyalCape", None)
    cape_pivot.location = (0, 0.25, 1.18)
    bpy.context.scene.collection.objects.link(cape_pivot)
    cape_pivot.parent = root

    cape_body = create_box("CapeCloth", (0.72, 0.06, 0.98), (0, 0.14, -0.46), mat_velvet, rot=(math.radians(16), 0, 0), bevel_width=0.015)
    cape_body.parent = cape_pivot
    cape_trim = create_box("CapeGoldTrim", (0.76, 0.08, 0.10), (0, 0.28, -0.92), mat_gold, rot=(math.radians(16), 0, 0), bevel_width=0.01)
    cape_trim.parent = cape_pivot

    export_glb(os.path.join(OUT_DIR, "royal_character.glb"), export_animations=False)


def build_gift_props():
    clear_scene()
    mat_iron = make_pbr_mat("Mat_BombIron", (0.10, 0.10, 0.14), metallic=0.85, roughness=0.28)
    mat_gold = make_pbr_mat("Mat_RoyalGold", (0.98, 0.78, 0.22), metallic=0.95, roughness=0.16, coat=0.35, emission=(0.45, 0.28, 0.02), emission_strength=0.25)
    mat_fuse = make_pbr_mat("Mat_FuseGlow", (1.0, 0.30, 0.12), metallic=0.0, roughness=0.3, emission=(1.0, 0.28, 0.08), emission_strength=3.0)
    mat_magma = make_pbr_mat("Mat_MeteorMagma", (0.95, 0.35, 0.08), metallic=0.3, roughness=0.35, emission=(1.0, 0.48, 0.08), emission_strength=1.8)

    # PropBomb
    bomb = bpy.data.objects.new("PropBomb", None)
    bpy.context.scene.collection.objects.link(bomb)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.34, location=(0, 0, 0))
    bs = bpy.context.active_object
    bs.name = "BombBody"
    set_smooth(bs, True)
    assign_mat(bs, mat_iron)
    bs.parent = bomb
    bb = create_torus_ring("BombBand", 0.35, 0.04, (0, 0, 0), mat_gold, major_seg=20, minor_seg=6)
    bb.parent = bomb
    cap = create_beveled_cylinder("BombCap", 0.14, 0.11, 0.16, 10, (0, 0, 0.34), mat_gold, bevel_width=0.01)
    cap.parent = bomb
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.10, location=(0, 0, 0.50))
    spark = bpy.context.active_object
    spark.name = "BombSpark"
    assign_mat(spark, mat_fuse)
    spark.parent = bomb

    # PropMeteor
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.42, location=(0, 0, 0))
    meteor = bpy.context.active_object
    meteor.name = "PropMeteor"
    for v in meteor.data.vertices:
        n = 0.85 + 0.3 * abs(math.sin(v.co.x * 5.1 + v.co.y * 3.7 + v.co.z * 7.3))
        v.co *= n
    assign_mat(meteor, mat_magma)

    # PropCoin
    coin = bpy.data.objects.new("PropCoin", None)
    bpy.context.scene.collection.objects.link(coin)
    disc = create_beveled_cylinder("CoinDisc", 0.36, 0.36, 0.10, 18, (0, 0, 0), mat_gold, bevel_width=0.025)
    disc.parent = coin
    ring = create_torus_ring("CoinRim", 0.33, 0.04, (0, 0, 0), mat_gold, major_seg=18, minor_seg=6)
    ring.parent = coin

    # PropShield
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.98, location=(0, 0, 0))
    shield = bpy.context.active_object
    shield.name = "PropShield"
    mat_shield = make_pbr_mat("Mat_ShieldGold", (1.0, 0.82, 0.25), metallic=0.6, roughness=0.15, emission=(1.0, 0.72, 0.12), emission_strength=0.9)
    assign_mat(shield, mat_shield)

    export_glb(os.path.join(OUT_DIR, "gift_props.glb"), export_animations=False)


if __name__ == "__main__":
    build_royal_arena()
    build_royal_character()
    build_gift_props()
    print("[Blender] All TAHTA SULTAN 3D GLB assets generated successfully.")
