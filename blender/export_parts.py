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


def upright(F, name, at, rows, round_top=0.003, round_end=0.003, expo=2.6, n=120, ring=40):
    """Lever part drawn by its side view: rows of (z, x front, x rear, half width, inset) from
    the top down, one level section per z, both ends rounded off. at = cockpit()'s mapping.
    Also returns the section (x front, x rear, half width, inset) as a function of z."""
    a, b = (F["catmull"]([Vector(q) for q in part], 600) for part in ([r[:3] for r in rows], [(r[0], *r[3:]) for r in rows]))

    def section(z):
        k = next((i for i in range(1, 600) if a[i].x <= z), 599)
        f = min(1, max(0, (a[k - 1].x - z) / (a[k - 1].x - a[k].x)))
        p, q = a[k - 1].lerp(a[k], f), b[k - 1].lerp(b[k], f)
        return p.y, p.z, q.y, q.z
    top, end, rings = rows[0][0], rows[-1][0], []
    cap = [1 - math.cos(math.pi / 2 * i / 10) for i in range(10)]
    zs = ([top - round_top * max(c, 0.002) for c in cap]
          + [top - round_top + (end + round_end - top + round_top) * i / n for i in range(n + 1)]
          + [end + round_end * max(c, 0.002) for c in cap[::-1]])
    for z in zs:
        xf, xr, w, inset = section(z)
        d = max(0, 1 - (top - z) / round_top, 1 - (z - end) / round_end)
        g = math.sqrt(max(0, 1 - d * d))
        rings.append([at((xf + xr) / 2 + x * g, inset + y * g, z)
                      for x, y in (F["superellipse"](2 * math.pi * j / ring, (xf - xr) / 2, w, expo) for j in range(ring))])
    ob = solid(name, rings)
    F["shade"](ob)
    return ob, section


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

    # brake/shift levers: rubber hoods with a high head; the metal blade covers the head's front
    # and runs down in one piece, the two shift buttons fill the recess in its rear edge
    hoods, chins, blades, buttons, ridges = [], [], [], [], []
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
        # the body under the head that carries the lever
        chins.append(upright(F, "chin", at, [(0.012, 0.0770, 0.040, 0.0100, 0.004), (-0.006, 0.0765, 0.043, 0.0096, 0.004),
                                             (-0.018, 0.0755, 0.052, 0.0084, 0.004), (-0.026, 0.0740, 0.060, 0.0066, 0.004)], expo=3.2, n=40)[0])
        blade, edge = upright(F, "lever", at, [
            (0.0210, 0.0785, 0.0690, 0.0066, 0.0045), (0.0120, 0.0836, 0.0700, 0.0076, 0.0042), (0.0000, 0.0842, 0.0715, 0.0078, 0.0040),
            (-0.0160, 0.0828, 0.0700, 0.0072, 0.0040), (-0.0270, 0.0800, 0.0630, 0.0062, 0.0036), (-0.0340, 0.0776, 0.0622, 0.0056, 0.0032),
            (-0.0440, 0.0742, 0.0602, 0.0051, 0.0024), (-0.0600, 0.0690, 0.0572, 0.0047, 0.0014), (-0.0740, 0.0650, 0.0550, 0.0045, 0.0007),
            (-0.0840, 0.0626, 0.0538, 0.0045, 0.0003), (-0.0885, 0.0616, 0.0490, 0.0045, 0.0001), (-0.0930, 0.0610, 0.0484, 0.0044, 0),
            (-0.1010, 0.0612, 0.0512, 0.0042, -0.0003), (-0.1090, 0.0622, 0.0536, 0.0039, -0.0006), (-0.1170, 0.0632, 0.0560, 0.0036, -0.0008)],
            round_end=0.0050, n=90, ring=36)
        blades.append(blade)
        # front button: textured strip along the blade; rear button: smooth wing behind it
        front, strip = upright(F, "shiftFront", at, [
            (-0.0290, 0.0660, 0.0605, 0.0040, 0.0034), (-0.0400, 0.0640, 0.0555, 0.0043, 0.0027), (-0.0560, 0.0605, 0.0515, 0.0042, 0.0016),
            (-0.0720, 0.0575, 0.0494, 0.0040, 0.0008), (-0.0868, 0.0560, 0.0500, 0.0038, 0.0002)], round_top=0.002, round_end=0.0006, expo=4.5, n=36)
        rear, _ = upright(F, "shiftRear", at, [
            (-0.0350, 0.0600, 0.0555, 0.0028, 0.0030), (-0.0420, 0.0570, 0.0495, 0.0032, 0.0025), (-0.0520, 0.0540, 0.0442, 0.0034, 0.0019),
            (-0.0620, 0.0521, 0.0432, 0.0033, 0.0013), (-0.0750, 0.0504, 0.0446, 0.0031, 0.0007), (-0.0866, 0.0506, 0.0474, 0.0029, 0.0002)],
            round_top=0.003, round_end=0.0010, expo=3.0, n=36)
        buttons += [front, rear]
        for k in range(24):                        # grip dots on the strip's outer flank
            z = -0.0370 - 0.0020 * k
            xr, hw, inset = strip(z)[1:]
            xf = edge(z)[1]
            for q in range(3):
                x = xr + (xf - xr) * (q + (0.95 if k % 2 else 0.55)) / 3.4
                out = (at(x, inset - hw - 0.01, z) - at(x, inset - hw, z)).normalized()
                buttons.append(F["turned"]("dot", at(x, inset - hw, z), out, [(0.00062, -0.0004), (0.00055, 0.00008), (0.0001, 0.00022)], seg=8))
    tapes += [fuse(F, "Hoods", hoods, ridges, 12000, fillet=2, melt=2), *chins, *buttons]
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
