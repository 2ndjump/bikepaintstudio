"""Build the optional add-on parts, a one-piece carbon cockpit, a carbon saddle on its
seatpost and the drivetrain (build_drivetrain.py), fitted to each frame variant: public/assets/parts_<discipline>_<style>.glb.
    blender --background --python blender/export_parts.py
Set VARIANTS in the exec globals to export a subset. Clears the scene; never saves the .blend.

Per GLB (same bike space as export_variants.py), one mesh per part and
material, <part>_<material>, with <part> = cockpit, saddle, drivetrain (the app shows
them separately) and <material> = a key of LOOKS. cockpit_barTape is a paint zone of the app
and carries paint UVs like the frame's (export_variants.py).
"""
import bpy, bmesh, math, os
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt as gltf_meshopt

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in dir() else r"C:\Users\Jannes\Documents\repo\bike frame designer\blender"
OUT = os.path.normpath(os.path.join(HERE, "..", "public", "assets"))
PART_VARIANTS = globals().get("VARIANTS", ("gravel_classic", "gravel_aero", "road_classic", "road_aero"))
COCKPIT_TRIS, SADDLE_TRIS = 26000, 24000
# material: base colour, metallic, roughness
LOOKS = {
    "carbon": ((0.012, 0.012, 0.013), 0.0, 0.34),     # plain satin black, no visible weave
    "black": ((0.045, 0.045, 0.048), 0.6, 0.38),
    "alu": ((0.66, 0.67, 0.69), 1.0, 0.32),
    "steel": ((0.82, 0.82, 0.83), 1.0, 0.20),         # chain and cassette
    "darkSteel": ((0.45, 0.45, 0.47), 1.0, 0.24),     # every other cog
    "gunmetal": ((0.19, 0.19, 0.20), 1.0, 0.42),      # brake lever blades
    "tape": ((0.016, 0.016, 0.017), 0.0, 0.85),       # hoods
    "barTape": ((0.016, 0.016, 0.017), 0.0, 0.85),    # stand-in: the app paints it
}


def load(name, **extra):
    ns = {"__file__": os.path.join(HERE, name), **extra}
    exec(compile(open(ns["__file__"]).read(), name, "exec"), ns)
    return ns


X = load("export_variants.py", VARIANTS=())      # helpers only, exports nothing
D = load("build_drivetrain.py")


def solid(name, rings):
    """Closed mesh through equally sized vertex rings."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(vs[0][::-1])
    bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return bpy.data.objects.new(name, me)


def bar(F, pts, a_keys, b_keys, n=260, ring=48, tape=None):
    """Handlebar half from the centre (tangent +-Y) to the drop end. The section frame
    is carried along without twist: a = fore-aft half chord of the tops, b = half
    thickness; both turn into the round drops. tape = (start, side): instead the bar tape
    from that fraction on, overlapping in a helix."""
    c = F["catmull"](pts, n)
    chord, rings, prev, s = Vector((1, 0, 0)), [], None, 0.0
    for i, p in enumerate(c):
        t = (c[min(i + 1, n - 1)] - c[max(i - 1, 0)]).normalized()
        if prev is not None:
            chord = prev.rotation_difference(t) @ chord
        chord = (chord - t * chord.dot(t)).normalized()
        up, prev = t.cross(chord), t
        a, b = (F["lerp_key"](k, i / (n - 1)) for k in (a_keys, b_keys))
        s += (p - c[max(i - 1, 0)]).length
        if tape and i / (n - 1) < tape[0]:
            continue
        ps = []
        for j in range(ring):
            th = 2 * math.pi * j / ring
            g = 0.0 if not tape else (0.0022 + 0.0011 * ((s / 0.021 + tape[1] * j / ring) % 1)) * min(1, 0.4 + 0.2 * len(rings))
            x, y = F["superellipse"](th, a + g, b + g, 2.0)
            ps.append(p + chord * x + up * y)
        rings.append(ps)
    ob = solid("bar", rings)
    if tape:
        tape_uvs(ob, rings, tape[1])
    return ob, c


def tape_uvs(ob, rings, s):
    """Paint UVs on a tape half: u once around with the seam on the drop's inner flank,
    v along the tape from the tops (0) to the bar end (1), by arc length."""
    n, me = len(rings[0]), ob.data
    mids = [sum(r, Vector()) / n for r in rings]
    v = [0.0]
    for a, b in zip(mids, mids[1:]):
        v.append(v[-1] + (b - a).length)
    k = int(len(rings) * 0.8)
    seam = min(range(n), key=lambda j: s * rings[k][j].y)
    uv = me.uv_layers.new(name="paint").data
    for poly in me.polygons:
        js = [(me.loops[li].vertex_index % n - seam) % n for li in poly.loop_indices]
        wrap = max(js) - min(js) > n / 2
        for li, j in zip(poly.loop_indices, js):
            # V flipped for glTF, see export_variants.py
            uv[li].uv = ((j + n if wrap and j < n / 2 else j) / n, 1 - v[me.loops[li].vertex_index // n] / v[-1])


def fuse(F, name, parts, cuts, tris, **kw):
    ob = F["fuse"](name, parts, cuts, kw.get("voxel", 0.0008), kw.get("fillet", 40), 16, 3, kw.get("melt", 8))
    X["decimate"](ob, tris)
    F["shade"](ob)
    for c in ("_build", "_cut"):
        bpy.data.collections.remove(bpy.data.collections[c])
    return ob


# ---------------------------------------------------------------- cockpit
def cockpit(F, gravel):
    """Stem and bar in one piece on the steering axis, with headset cover, spacer and levers."""
    up, fwd, top = F["ht_up"], F["fwd_n"], F["ht_top"]
    sweep, turned = F["sweep"], F["turned"]
    COVER, SPACER, STEM_H, R = 0.013, 0.010, 0.040, 0.0195     # R: cover, spacer and stem are flush
    base = top + up * (COVER + SPACER)
    mid = base + up * (STEM_H * 0.52)
    rise = math.atan2(fwd.z, fwd.x) - 7 * math.pi / 180      # a -7 degree stem
    clamp = mid + Vector((math.cos(rise), 0, math.sin(rise))) * (0.090 if gravel else 0.105)

    # half bar, relative to the clamp: x forward, y outwards, z up
    w, flare = (0.215, 0.034) if gravel else (0.196, 0.010)
    reach, drop = (0.070, 0.116) if gravel else (0.078, 0.124)
    half = [(0, 0, 0), (-0.001, 0.055, 0.001), (-0.006, 0.110, 0.001), (-0.005, w - 0.045, 0),
            (0.010, w - 0.014, -0.002), (0.038, w - 0.001, -0.007), (reach, w + 0.02 * flare, -0.020),
            (reach + 0.014, w + 0.22 * flare, -0.048), (reach + 0.004, w + 0.55 * flare, -0.80 * drop),
            (reach - 0.032, w + 0.82 * flare, -0.97 * drop), (0.0, w + 0.93 * flare, -1.03 * drop),
            (-0.042, w + flare, -1.07 * drop)]
    parts, cuts, ends, tapes, wraps = [], [], [], [], []
    for s in (1, -1):
        pts = [clamp + Vector((x, s * y, z)) for x, y, z in half]
        section = (((0, 0.0225), (0.22, 0.0215), (0.36, 0.0125), (1, 0.0119)),
                   ((0, 0.0115), (0.22, 0.0095), (0.36, 0.0125), (1, 0.0119)))
        ob, c = bar(F, pts, *section)
        wraps.append(bar(F, pts, *section, n=420, ring=28, tape=(0.227, s))[0])
        F["shade"](wraps[-1])
        parts.append(ob)
        d = (c[-1] - c[-3]).normalized()
        ends.append((c[-1], d))
    parts.append(sweep("steererClamp", None, [base, base + up * STEM_H], ((0, R), (1, 0.0185)), n=16, ring=96))
    # low enough at the steerer to clear the spacer below, flattening and widening into the tops
    parts.append(sweep("stem", None, [mid - (clamp - mid) * 0.02, clamp + Vector((0.004, 0, 0))], ((0, 0.0190),),
                       wy_keys=((0, 0.98), (0.5, 1.0), (1, 2.5)), wz_keys=((0, 0.86), (0.2, 0.90), (0.5, 0.86), (1, 0.52)),
                       expo=2.6, n=60, ring=96))
    cap = base + up * STEM_H
    cuts.append(sweep("cutCap", None, [cap - up * 0.0022, cap + up * 0.02], ((0, 0.0135),), n=8, ring=96))
    for p, d in ends:
        cuts.append(sweep("cutEnd", None, [p - d * 0.0015, p + d * 0.01], ((0, 0.0098),), n=8, ring=64,
                          side=Vector((0, 0, 1))))
    carbon = fuse(F, "Cockpit", parts, cuts, COCKPIT_TRIS)

    # cover: rises out of the head tube's own top section and turns round towards the spacer
    k = lambda keys: ((0, F["lerp_key"](keys, 1)),)
    sweep("headTop", None, [top - up * 0.01, top], k(F["HT_R"]), wy_keys=((0, F["S"](1.0, 0.9)),), wz_keys=k(F["HT_WZ"]),
          kamm_keys=k(F["HT_KAMM"]), expo=F["S"](2.0, 2.3), n=2, ring=96, lead=fwd)
    c, ring = F["SECTIONS"]["headTop"][-1]
    def cover_ring(h, t, grow=0.0):
        out = []
        for p in ring:
            d = p - c
            d -= up * d.dot(up)
            out.append(top + up * h + d.normalized() * (d.length + (R - d.length) * t + grow))
        return out
    ease = lambda t: 1 - (1 - t) ** 1.8
    cover = solid("cover", [cover_ring(-0.0020, 0, -0.0012), cover_ring(0.0002, 0, -0.0005), cover_ring(0.0007, 0)]
                  + [cover_ring(0.0007 + (COVER - 0.0012) * k / 20, ease(k / 20)) for k in range(1, 21)]
                  + [cover_ring(COVER, 1, -0.0005)])
    F["shade"](cover)
    sp = [(0.0170, 0), (R - 0.0005, 0), (R, 0.0005), (R, SPACER - 0.0005), (R - 0.0005, SPACER), (0.0170, SPACER)]
    black = [cover, turned("spacer", top + up * COVER, up, sp),
             turned("topCap", cap, up, [(0.0133, -0.003), (0.0133, -0.0010), (0.0128, -0.0004), (0.0058, -0.0004), (0.0052, -0.0009)])]
    alu = [turned("topBolt", cap, up, [(0.0052, -0.0012), (0.0048, -0.0004), (0.0036, -0.0004), (0.0029, -0.0008), (0.0029, -0.0026)], hex_from=4)]
    for p, d in ends:
        black.append(turned("plug", p, d, [(0.0148, -0.001), (0.0150, 0.0010), (0.0140, 0.0024), (0.0110, 0.0030), (0.0005, 0.0032)]))

    # brake/shift levers: rubber hoods with a high head; a faceted cover on the head's front,
    # the metal blade coming out of a notch below it, the shift paddle close behind the blade
    hoods, covers, notches, blades, paddles, ridges, ribs = [], [], [], [], [], [], []
    for s in (1, -1):
        # x from the front of the bar, i inwards; lower points lean out with the flare
        at = lambda x, i, z: clamp + Vector((reach + x, s * (w - i + flare * min(1, max(0, -z / 0.12))), z))
        hoods.append(sweep("hood", None, [at(-0.012, 0, -0.012), at(0.020, 0, -0.010), at(0.050, 0.002, -0.001), at(0.066, 0.004, 0.015), at(0.069, 0.0045, 0.031)],
                           ((0, 0.0165), (0.10, 0.0172), (0.40, 0.0152), (0.68, 0.0163), (0.86, 0.0156), (0.95, 0.0128), (1, 0.0075)),
                           wy_keys=((0, 1.10), (0.35, 0.90), (0.65, 0.84), (1, 0.84)),
                           wz_keys=((0, 1.12), (0.5, 1.18), (1, 1.0)), expo=2.5, n=70, ring=64))
        sec = F["SECTIONS"]["hood"]
        for k in range(4):                         # grip ridges: slanting from the outer flank over the top
            path = []
            for q in range(9):
                c, ring = sec[15 + 5 * k + q // 2]
                a = math.radians(-15 + 13 * q)
                aim = Vector((0, s * math.cos(a), math.sin(a)))
                path.append(max(ring, key=lambda p: (p - c).normalized().dot(aim)))
            ridges.append(sweep("groove", None, path, ((0, 0.0006), (0.25, 0.0015), (0.75, 0.0015), (1, 0.0006)), n=30, ring=12, side=Vector((1, 0, 0))))
        # cover sections (z, half width, half width of the front facet, x of back / flank edge / front)
        covers.append(solid("leverCover", [[at(x, 0.004 + y, z + 0.35 * max(0, 0.0765 - x)) for x, y in ((xb, -b), (xs, -b), (xf, -a), (xf, a), (xs, b), (xb, b))]
                                           for z, b, a, xb, xs, xf in ((0.0275, 0.0070, 0.0045, 0.070, 0.0822, 0.0845), (0.0120, 0.0108, 0.0062, 0.064, 0.0812, 0.0862),
                                                                       (-0.0040, 0.0124, 0.0070, 0.060, 0.0795, 0.0855), (-0.0220, 0.0112, 0.0068, 0.060, 0.0765, 0.0815))]))
        notches.append(sweep("notch", None, [at(0.0660, 0.004, -0.026), at(0.1000, 0.004, -0.026)], ((0, 0.0082),), wz_keys=((0, 1.95),), expo=3.5, n=6, ring=48))
        blades.append(sweep("lever", None, [at(0.0745, 0.004, -0.004), at(0.0755, 0.004, -0.016), at(0.0775, 0.0045, -0.031), at(0.0735, 0.003, -0.057), at(0.0635, 0.001, -0.088), at(0.0600, 0, -0.103), at(0.0665, -0.001, -0.117)],
                            ((0, 0.0100),),
                            wy_keys=((0, 0.64), (0.14, 0.67), (0.34, 0.84), (0.50, 0.78), (0.70, 0.66), (0.86, 0.62), (0.94, 0.58), (0.975, 0.46), (0.992, 0.28), (1, 0.08)),
                            wz_keys=((0, 0.58), (0.10, 0.62), (0.32, 0.62), (0.50, 0.56), (0.70, 0.52), (0.86, 0.46), (0.94, 0.38), (0.975, 0.30), (0.992, 0.18), (1, 0.05)), expo=2.4, n=110, ring=36))
        path = [at(0.0640, 0.001, -0.012), at(0.0645, -0.0005, -0.030), at(0.0590, -0.0015, -0.057), at(0.0505, -0.0025, -0.084), at(0.0475, -0.0030, -0.093)]
        paddles.append(sweep("shiftPaddle", None, path, ((0, 0.0100),), wy_keys=((0, 0.50), (0.5, 0.60), (0.92, 0.54), (1, 0.34)),
                             wz_keys=((0, 0.36), (0.25, 0.42), (0.55, 0.78), (0.80, 0.80), (0.94, 0.56), (1, 0.26)), expo=3.0, n=50, ring=40))
        for k in range(9):                         # ribs on the outer flank, a wider line between the two buttons
            c, ring = F["SECTIONS"]["shiftPaddle"][20 + 3 * k]
            m = max(ring, key=lambda p: s * p.y)
            m = Vector((c.x, m.y, c.z))
            ribs.append(sweep("rib", None, [m + Vector((-0.011, 0, -0.004)), m + Vector((0.011, 0, 0.004))], ((0, 0.0010 if k == 4 else 0.0006),), n=6, ring=12))
    tapes.append(fuse(F, "Hoods", hoods, ridges, 12000, fillet=2, melt=2))
    tapes += [fuse(F, "LeverCovers", covers, notches, 5000, voxel=0.0005, fillet=2, melt=1),
              fuse(F, "ShiftPaddles", paddles, ribs, 9000, voxel=0.0004, fillet=1, melt=1)]
    F["shade"](blades[0]), F["shade"](blades[1])
    return {"carbon": [carbon], "black": black, "alu": alu, "tape": tapes, "barTape": wraps, "gunmetal": blades}


# ---------------------------------------------------------------- saddle
RAIL_L = 0.690          # BB -> rail clamp along the seat tube
NOSE, TAIL = 0.128, -0.118
SADDLE_SCALE = 0.88     # about the rail clamp: 216 x 126 mm


def saddle(F):
    """Short-nose shell with a relief channel on carbon rails, and the seatpost."""
    st, key = F["st_dir"], F["lerp_key"]
    o = F["BB"] + st * RAIL_L
    K = SADDLE_SCALE
    AT = lambda x, y, z: o + Vector((x, y, z)) * K
    W = ((0, 0.0185), (0.32, 0.0230), (0.52, 0.0370), (0.74, 0.0650), (0.88, 0.0715), (1, 0.0670))
    Z = ((0, 0.0385), (0.18, 0.0415), (0.55, 0.0400), (1, 0.0475))
    DROP = ((0, 0.0200), (0.35, 0.0220), (0.7, 0.0210), (1, 0.0130))
    NS, NV, THICK = 150, 60, 0.0052
    rings = []
    for i in range(NS):
        # denser towards the rounded ends
        u = 0.5 - 0.5 * math.cos(math.pi * (0.004 + 0.992 * i / (NS - 1)))
        x = NOSE + (TAIL - NOSE) * u
        dn, dt = min(1, u / 0.085), min(1, (1 - u) / 0.17)
        tail = (1 - (1 - dt) ** 2.6) ** (1 / 2.6)
        w = key(W, u) * math.sqrt(1 - (1 - dn) ** 2) * tail
        # the nose curls down to the skirt's own lower edge, which runs on level around it
        curl = key(DROP, u) * (1 - dn) ** 2
        d = (key(DROP, u) - curl) * min(1, tail + 0.15)
        z = key(Z, u) - curl - 0.004 * (1 - dt) ** 2
        upper, lower = [], []
        for j in range(NV + 1):
            v = math.sin(math.pi / 2 * (2 * j / NV - 1))
            h = z - d * abs(v) ** 2.7
            upper.append(AT(x, w * v, h))
            lower.append(AT(x - 0.0035 * (1 - dn), max(w - 0.0035, w * 0.6) * v, h - THICK))
        rings.append(upper + lower[::-1])
    parts = [solid("shell", rings)]
    for s in (1, -1):
        rail = [(0.098, 0.009, 0.031), (0.076, 0.014, 0.017), (0.050, 0.0205, 0.002), (0.025, 0.022, 0),
                (-0.045, 0.022, 0), (-0.070, 0.026, 0.004), (-0.090, 0.034, 0.022), (-0.102, 0.038, 0.037)]
        parts.append(F["sweep"]("rail", None, [AT(x, s * y, z) for x, y, z in rail], ((0, 0.0040 * K),),
                                wz_keys=((0, 1.15),), n=90, ring=32))
    # relief channel: a slot through the shell, wider in the middle
    slot = []
    for zz in (0.020, 0.070):
        ring = []
        for j in range(96):
            a = 2 * math.pi * j / 96
            c, s = math.cos(a), math.sin(a)
            x = 0.010 + 0.076 * math.copysign(abs(c) ** 0.8, c)
            ring.append(AT(x, (0.0085 - 0.03 * (x - 0.010)) * math.copysign(abs(s) ** 0.8, s), zz))
        slot.append(ring)
    shell = fuse(F, "Saddle", parts, [solid("slot", slot)], SADDLE_TRIS, fillet=12, melt=2)

    # seatpost: the seat tube opening's section, round at the head
    r = key(F["ST_R"], 1) * F["ST_BORE"] * 0.985
    wy, wz, km = (F[k][-1][1] for k in ("ST_WY", "ST_WZ", "ST_KAMM"))
    a = F["st_on"](1 - 0.030 / F["ST_LEN"])
    post = F["sweep"]("post", None, [a, o], ((0, r),), wy_keys=((0, wy), (0.80, wy), (1, 0.0100 / r)),
                      wz_keys=((0, wz), (0.72, wz), (1, 0.0070 / r)), kamm_keys=((0, km), (0.72, km), (1, 0)),
                      expo=F["S"](2.0, 2.3), n=60, ring=64, lead=Vector((1, 0, 0)))
    F["shade"](post)
    # slim side clamp: a thin cross tube between the rails, one small disc outside each
    side = Vector((0, 1, 0))
    head = F["cylinder_y"]("head", None, o, 0.0074 * K, 0.0184 * K, ring=64, edge=0.0006)
    F["shade"](head)
    black, alu = [F["cylinder_y"]("axle", None, o, 0.0028, 0.0275 * K, ring=32)], []
    for s in (1, -1):
        black.append(F["cylinder_y"]("clampDisc", None, o + side * (s * 0.0269 * K), 0.0070 * K, 0.0015, ring=64, edge=0.0006))
        alu.append(F["turned"]("clampBolt", o + side * (s * (0.0269 * K + 0.0015)), side * s,
                               [(0.0040, -0.0005), (0.0040, 0.0008), (0.0036, 0.0012), (0.0024, 0.0012), (0.0020, 0.0009), (0.0020, -0.0004)],
                               hex_from=4))
    return {"carbon": [shell, post, head], "black": black, "alu": alu}


# ---------------------------------------------------------------- export
def export_parts(variant):
    X["clear_scene"]()
    F = load("build_frame.py", VARIANT=variant)      # geometry and builders, no frame
    gravel = variant.startswith("gravel")
    out = []
    for part, groups in (("cockpit", cockpit(F, gravel)), ("saddle", saddle(F)), ("drivetrain", D["build"](F, fuse, solid, gravel))):
        for name, obs in groups.items():
            for ob in obs:
                if not ob.users_scene:
                    bpy.context.scene.collection.objects.link(ob)
                if name == "black" and part != "drivetrain":
                    F["shade"](ob)
                    ob.data.set_sharp_from_angle(angle=35 * math.pi / 180)
            out.append(X["join"](obs, f"{part}_{name}", X["principled"](name, *LOOKS[name])))
    bpy.ops.object.select_all(action='DESELECT')
    for ob in out:
        ob.select_set(True)
    gltf_meshopt.EXP_FILTER_BITS = 16        # see export_variants.py
    path = os.path.join(OUT, f"parts_{variant}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_vertex_color='NONE', export_attributes=False,
                              export_animations=False, export_meshopt_compression_enable=True)
    return {"file": path, "bytes": os.path.getsize(path), "tris": {o.name: len(o.data.polygons) for o in out}}


for v in PART_VARIANTS:
    print("PARTS", export_parts(v))
