"""2x12 drivetrain for export_parts.py: cranks, pedals, chainrings, cassette, chain, both
derailleurs and the brake calipers, placed on a variant's BB, axles, stays and seat tube. `build(F, fuse, solid, gravel)`
returns {material: [objects]}; F is build_frame.py's namespace. Aero frames get
a closed big chainring, classic ones an open four-arm spider.

Everything turns in the side plane (x, z); y runs across, the drive side is -y. The chain
follows tangents and arcs around ring, cog and the two pulleys; the derailleur cage swings
until the loop is a whole number of links, so rollers and teeth mesh all the way round."""
import bpy, bmesh, math
from mathutils import Vector

PITCH = 0.0127
COGS = {True: (11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 32, 36), False: (11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34)}
RINGS = {True: (46, 30), False: (50, 34)}
RING_Y = {True: 0.0635, False: 0.0580}      # outer ring; clears the chainstay
COG_Y, COG_STEP, COG_ON = 0.0557, 0.0032, 5  # smallest cog, spacing, cog the chain runs on
PULLEY = 12
CRANK = 0.1725
ROTOR_Y = {"chainStayR": 0.0515, "forkBladeR": 0.0445}   # as in build_wheels.build

pitch_r = lambda n: PITCH / (2 * math.sin(math.pi / n))
polar = lambda c, r, a: (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


def mesh(name, verts, faces, sharp=35):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(sharp))
    return bpy.data.objects.new(name, me)


def plate(name, outline, y0, y1, hole=None):
    """Side-plane outline [(x, z)] between y0 and y1; hole = (centre, radius)."""
    n = len(outline)
    v = [(x, y, z) for y in (y0, y1) for x, z in outline]
    f = [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
    if hole is None:
        return mesh(name, v, f + [tuple(range(n)), tuple(range(n, 2 * n))])
    (cx, cz), r = hole
    inner = [polar((cx, cz), r, math.atan2(z - cz, x - cx)) for x, z in outline]
    v += [(x, y, z) for y in (y0, y1) for x, z in inner]
    for j in range(n):
        k = (j + 1) % n
        f += [(j, k, 2 * n + k, 2 * n + j), (n + j, n + k, 3 * n + k, 3 * n + j), (2 * n + j, 2 * n + k, 3 * n + k, 3 * n + j)]
    return mesh(name, v, f)


def disc(name, c, r, y0, y1, seg=40):
    return plate(name, [polar(c, r, 2 * math.pi * j / seg) for j in range(seg)], y0, y1)


def sprocket(name, c, n, y, thick, hole, phase):
    """Toothed ring; a roller sits in the valley at angle `phase`."""
    rp, out = pitch_r(n), []
    for k in range(n):
        for f, dr in ((0, -0.0038), (0.20, -0.0030), (0.40, 0.0030), (0.60, 0.0030), (0.80, -0.0030)):
            out.append(polar(c, rp + dr, phase + 2 * math.pi * (k + f) / n))
    # Rounded edges, shaded smoothly into the narrow faces: every tooth catches the light.
    b, m = 0.0004, len(out)
    inset = []
    for j in range(m):
        d = Vector(out[(j + 1) % m]) - Vector(out[j - 1])
        inset.append(tuple(Vector(out[j]) + Vector((-d.y, d.x)).normalized() * b))
    round_ = lambda q: [polar(c, q, math.atan2(z - c[1], x - c[0])) for x, z in out]
    y0, y1 = y - thick / 2, y + thick / 2
    loops = [(out, y0 + b), (out, y1 - b), (inset, y1), (round_(hole + b), y1), (round_(hole), y1 - b), (round_(hole), y0 + b), (round_(hole + b), y0), (inset, y0)]
    return mesh(name, [(x, yy, z) for o, yy in loops for x, z in o],
                [(i * m + j, i * m + (j + 1) % m, (i + 1) % 8 * m + (j + 1) % m, (i + 1) % 8 * m + j) for i in range(8) for j in range(m)], sharp=60)


# ---------------------------------------------------------------- chain path
def chain_path(wheels):
    """wheels: [(centre, signed radius, y)], + = counter-clockwise. Returns the closed
    path as segments (length, point at distance) and the arc start angle per wheel."""
    m = len(wheels)
    N = []
    for i in range(m):
        (c1, r1, _), (c2, r2, _) = wheels[i], wheels[(i + 1) % m]
        d = complex(c2[0] - c1[0], c2[1] - c1[1])
        k = r1 - r2
        t = d / complex(math.sqrt(abs(d) ** 2 - k * k), -k)
        N.append(t * -1j)                         # touch point = centre + signed radius * N
    segs, starts = [], []
    for i in range(m):
        c, r, y = wheels[i]
        s = 1 if r > 0 else -1
        a_in, a_out = (math.atan2((n * s).imag, (n * s).real) for n in (N[i - 1], N[i]))
        sweep = ((a_out - a_in) * s) % (2 * math.pi)
        starts.append(a_in)
        segs.append((sweep * abs(r), lambda q, c=c, r=abs(r), a=a_in, s=s, y=y: (*polar(c, r, a + s * q / r), y)))
        c2, r2, y2 = wheels[(i + 1) % m]
        p = complex(*c) + N[i] * r
        e = complex(*c2) + N[i] * r2
        L = abs(e - p)
        segs.append((L, lambda q, p=p, e=e, L=L, y=y, y2=y2: ((p + (e - p) * q / L).real, (p + (e - p) * q / L).imag, y + (y2 - y) * q / L)))
    return segs, starts


def along(segs, q):
    q %= sum(l for l, _ in segs)
    for l, f in segs:
        if q <= l:
            return f(q)
        q -= l
    return segs[0][1](0)


def chain(segs, links):
    """(outer plates, inner plates + rollers + rivets): waisted plates with rounded edges,
    the outer ones slotted, and chamfered rivet heads."""
    total = sum(l for l, _ in segs)
    pts = [along(segs, total * i / links) for i in range(links)]
    outer, inner = ([], []), ([], [])

    def add(part, o, t, n, loops, closed=False):
        """Skin over equally long loops [(outline, y)]; closed joins the last to the first, else caps."""
        verts, faces = part
        b, k, m = len(verts), len(loops[0][0]), len(loops)
        for ring, y in loops:
            verts.extend(o + t * u + n * v + Vector((0, y, 0)) for u, v in ring)
        faces.extend((b + a * k + j, b + a * k + (j + 1) % k, b + (a + 1) % m * k + (j + 1) % k, b + (a + 1) % m * k + j)
                     for a in range(m if closed else m - 1) for j in range(k))
        if not closed:
            faces.extend((tuple(range(b, b + k)), tuple(range(b + (m - 1) * k, b + m * k))))

    circle = lambda r, seg: [(r * math.cos(2 * math.pi * j / seg), r * math.sin(2 * math.pi * j / seg)) for j in range(seg)]

    def outline(h, r, waist):
        """Figure of eight around both rivets, counterclockwise from the lower waist."""
        end = [(h + r * math.cos(a), r * math.sin(a)) for a in (math.radians(d) for d in range(-112, 113, 28))]
        half = [(h / 2, -waist), (h * 0.66, -waist - 0.12 * (r - waist))] + end + [(h * 0.66, waist + 0.12 * (r - waist))]
        return half + [(h - u, -v) for u, v in half]

    for i in range(links):
        a, b = (Vector((p[0], p[2], p[1])) for p in (pts[i], pts[(i + 1) % links]))
        t = (b - a).normalized()
        n = Vector((-t.z, 0, t.x)).normalized()
        h = (b - a).length
        for s in (1, -1):
            if i % 2:
                shape, face = outline(h, 0.0041, 0.0027), outline(h, 0.0037, 0.0023)
                slot = []
                for u, v in face:                  # slot points at the same bearing as the outline's
                    c = math.atan2(v / 0.0010, (u - h / 2) / 0.0021)
                    slot.append((h / 2 + 0.0021 * math.cos(c), 0.0010 * math.sin(c)))
                add(outer, a, t, n, [(shape, s * 0.0021), (shape, s * 0.0026), (face, s * 0.0029), (slot, s * 0.0029), (slot, s * 0.0021)], closed=True)
            else:
                add(inner, a, t, n, [(outline(h, 0.0042, 0.0031), s * 0.0012), (outline(h, 0.0042, 0.0031), s * 0.0017), (outline(h, 0.0039, 0.0028), s * 0.0020)])
            add(inner, a, t, n, [(circle(0.0020, 10), s * 0.0028), (circle(0.0020, 10), s * 0.0031), (circle(0.0016, 10), s * 0.0034),
                                 (circle(0.0009, 10), s * 0.0034), (circle(0.0006, 10), s * 0.0031)])
        add(inner, a, t, n, [(circle(0.0038, 14), -0.0012), (circle(0.0038, 14), 0.0012)])
    return mesh("chainOuter", *outer, sharp=60), mesh("chainInner", *inner, sharp=60)


# ---------------------------------------------------------------- build
def build(F, fuse, solid, gravel):
    sweep, turned, cyl = F["sweep"], F["turned"], F["cylinder_y"]
    X3 = lambda p, y: Vector((p[0], y, p[1]))
    bb, hub = (F["BB"].x, F["BB"].z), (F["rear_hub"].x, F["rear_hub"].z)
    big, small = RINGS[gravel]
    cogs = COGS[gravel]
    ry, cy = -RING_Y[gravel], -(COG_Y - COG_ON * COG_STEP)
    guide = (hub[0] + 0.012, hub[1] - 0.081)
    out = {k: [] for k in ("carbon", "black", "alu", "steel", "darkSteel", "gunmetal")}

    # ---- chain: swing the cage (from 20 degrees forward) until an even number of links fits
    def loop(deg):
        a = math.radians(deg - 90)
        tension = polar(guide, 0.072, a)
        wheels = [(bb, pitch_r(big), ry), (hub, pitch_r(cogs[COG_ON]), cy), (guide, -pitch_r(PULLEY), cy), (tension, pitch_r(PULLEY), cy)]
        segs, starts = chain_path(wheels)
        return tension, segs, starts, sum(l for l, _ in segs) / PITCH
    miss = lambda deg: abs((loop(deg)[3] + 1) % 2 - 1)
    deg = min((d / 20 for d in range(100, 1000)), key=lambda d: miss(d) + 0.0002 * abs(d - 20))
    tension, segs, starts, n = loop(deg)
    links = 2 * round(n / 2)
    print("CHAIN", links, "links, cage", deg, "deg, off by", round(n - links, 4))
    for look, ob in zip(("steel", "darkSteel"), chain(segs, links)):
        out[look].append(ob)

    def phase(i, teeth):
        """Angle of a roller on wheel i: the first one after the chain touches it."""
        q = sum(l for l, _ in segs[:2 * i])
        step = sum(l for l, _ in segs) / links
        first = (math.ceil(q / step) * step - q) / pitch_r(teeth)
        return starts[i] + (-first if i == 2 else first)

    # ---- chainrings
    out["black"] += [sprocket("ringBig", bb, big, ry, 0.0024, pitch_r(big) - 0.0165, phase(0, big)),
                     sprocket("ringSmall", bb, small, ry + 0.0070, 0.0022, pitch_r(small) - 0.0110, 0)]

    # ---- cassette: two tones in turn, so the cogs stay readable from a distance
    for i, t in enumerate(cogs):
        hole = 0.0150 if i == 0 else max(0.0150, pitch_r(cogs[i - 1]) - 0.0070)
        out["darkSteel" if i % 2 else "steel"].append(sprocket(f"cog{t}", hub, t, -(COG_Y - i * COG_STEP), 0.0017, hole, phase(1, t) if i == COG_ON else 0.1 * i))
        # carrier showing dark around the next smaller cog, where the step leaves room for it
        rim = pitch_r(cogs[i - 1]) + 0.0046
        if i and rim < pitch_r(t) - 0.0045:
            out["black"].append(disc("carrier", hub, rim, -(COG_Y - i * COG_STEP) - 0.0014, -(COG_Y - i * COG_STEP), 48))
    out["black"].append(disc("freehub", hub, 0.0165, -0.0550, -0.0190))
    out["alu"].append(plate("lockring", [polar(hub, 0.0155, 2 * math.pi * j / 48) for j in range(48)], -0.0578, -0.0562, (hub, 0.0075)))

    # ---- cranks: drive side forward, left arm back
    axle = lambda y: F["BB"] + Vector((0, y, 0))
    yo = -ry
    for s, dirx, ys in ((-1, 1, (yo + 0.0105, yo + 0.0120, yo + 0.0150, yo + 0.0185)), (1, -1, (0.0570, 0.0645, 0.0715, 0.0790))):
        path = [F["BB"] + Vector((dirx * x, s * y, 0)) for x, y in zip((0, 0.055, 0.110, CRANK), ys)]
        aero = F["AERO"]
        # classic: a broad, flat-faced arm; aero: a slim one
        wide, flat = (((0, 0.0145), (0.4, 0.0115), (0.8, 0.0110), (1, 0.0125)), ((0, 0.48),)) if aero else \
                     (((0, 0.0205), (0.35, 0.0180), (0.8, 0.0145), (1, 0.0140)), ((0, 0.36), (1, 0.46)))
        parts = [sweep("arm", None, path, wide, wz_keys=flat, expo=2.8 if aero else 3.4, n=60, ring=48, side=Vector((0, 0, 1))),
                 cyl("bossBB", None, path[0], 0.0190 if aero else 0.0215, 0.0075, edge=0.0015), cyl("bossPedal", None, path[-1], 0.0130 if aero else 0.0145, 0.0066, edge=0.0015)]
        cuts = []
        if s < 0:
            for k in range(4):
                out["alu"].append(disc("ringBolt", polar(bb, pitch_r(small) - 0.0065, math.radians(90 * k + (45 if aero else 0))), 0.0042, ry - 0.0010, ry + 0.0085, 24))
            R = pitch_r(big) - 0.0085
            if not aero:                           # one-piece spider: a flat disc with four swept windows
                parts.append(disc("spider", bb, R, ry - 0.0046, ry - 0.0002, 160))

                def patch(a, r0, r1, w0, w1, lean, y0, y1):
                    """Rounded annular sector around angle a, half widths w0/w1 (degrees), leaning with the radius."""
                    p = []
                    for q in range(64):
                        u, v = (math.copysign(abs(g(2 * math.pi * q / 64)) ** 0.45, g(2 * math.pi * q / 64)) for g in (math.cos, math.sin))
                        h = (v + 1) / 2
                        p.append(polar(bb, r0 + (r1 - r0) * h, a + math.radians(u * (w0 + (w1 - w0) * h) + lean * (h - 0.5))))
                    return plate("window", p, y0, y1)
                for k in range(4):
                    a = math.radians(45 + 90 * k)          # one spider arm behind the crank arm
                    cuts.append(patch(a, 0.0330, R - 0.0085, 17, 31, 24, ry - 0.0050, ry + 0.02))
                    cuts.append(patch(a + math.radians(47), 0.0400, R - 0.0150, 11, 8, 14, ry - 0.0100, ry - 0.0034))   # pockets
            else:                                  # closed, slightly domed ring instead of the four arms
                dome = [(R, 0.0012), (R, -0.0022)] + [(R * (1 - k / 12), -0.0024 - 0.0046 * (1 - (1 - k / 12) ** 2)) for k in range(1, 11)]
                parts.append(solid("aeroRing", [[Vector((*polar((bb[0], 0), r, 2 * math.pi * q / 128), 0)).xzy + Vector((0, ry + y, bb[1])) for q in range(128)] for r, y in dome]))
        face = s * (ys[0] + 0.0075)
        cuts.append(cyl("cutBolt", None, axle(face), 0.0105 if aero else 0.0130, 0.0020))
        if not aero:
            cuts.append(cyl("cutHollow", None, axle(face), 0.0088, 0.0120))
        out["carbon"].append(fuse(F, "Crank", parts, cuts, 14000, fillet=14 if aero else 5, melt=4 if aero else 2))
        if aero:
            out["alu"].append(turned("crankBolt", axle(face), Vector((0, s, 0)), [(0.0104, -0.0021), (0.0100, -0.0008), (0.0060, -0.0008), (0.0050, -0.0014), (0.0050, -0.0040)], hex_from=4))
        else:                                      # broad bright ring around the hollow axle
            out["alu"].append(turned("crankRing", axle(face), Vector((0, s, 0)), [(0.0129, -0.0021), (0.0129, 0.0004), (0.0124, 0.0010), (0.0100, 0.0010), (0.0092, 0.0004), (0.0088, -0.0110)]))
        # pedal: a level road platform on its axle
        end = path[-1]
        at = lambda d: end + Vector((0, s * d, 0))
        body = [sweep("platform", None, [at(0.0165), at(0.0690)], ((0, 0.0300), (0.25, 0.0410), (0.8, 0.0420), (1, 0.0330)),
                      wz_keys=((0, 0.17),), expo=2.8, n=40, ring=64, side=Vector((1, 0, 0))),
                sweep("barrel", None, [at(0.0120), at(0.0700)], ((0, 0.0085), (1, 0.0075)), n=30, ring=48, side=Vector((1, 0, 0)))]
        slot = [plate("slot", [(end.x + x + dx, end.z + z) for x, z in ((-0.009, -0.02), (0.009, -0.02), (0.009, 0.02), (-0.009, 0.02))],
                      *sorted((end.y + s * 0.030, end.y + s * 0.056))) for dx in (-0.0235, 0.0235)]
        out["black"].append(fuse(F, "Pedal", body, slot, 7000, fillet=6, melt=3))
        out["alu"].append(disc("pedalAxle", (end.x, end.z), 0.0052, *sorted((end.y + s * 0.0060, end.y + s * 0.0170)), 32))
    out["black"].append(disc("spindle", bb, 0.0119, ry - 0.0060, 0.0560, 48))

    # ---- rear derailleur, mounted straight on the axle: upper knuckle, a parallelogram of two
    # links on four pins, lower knuckle with the cage pivot, and the cage around both pulleys
    X1, up3 = Vector((1, 0, 0)), Vector((0, 0, 1))

    def link(name, a, b, axis, w, t):
        """Rounded plate from pivot a to pivot b; axis = pivot axis, w = half widths along it at
        a and b, t = thickness. Returns (body, recess in its outer face)."""
        e = b - a
        L = e.length
        e, ax = e / L, (axis - e * axis.dot(e) / L / L).normalized()
        n = ax.cross(e)
        if n.y > 0:
            n = -n                                 # outwards, the drive side

        def rings(inset, h0, h1):
            out = []
            for h in (h0, h1):
                ring = []
                for q in range(64):
                    c, d = (math.copysign(abs(g(2 * math.pi * q / 64)) ** 0.5, g(2 * math.pi * q / 64)) for g in (math.cos, math.sin))
                    k = (d + 1) / 2
                    ring.append(a + e * (L / 2 + (L / 2 + 0.0050 - inset) * d) + ax * ((w[0] + (w[1] - w[0]) * k - inset) * c) + n * h)
                out.append(ring)
            return out
        return solid(name, rings(0, -t / 2, t / 2)), solid(name + "Recess", rings(0.0042, t / 2 - 0.0007, t / 2 + 0.004))

    def pin(o, axis, half):
        """Pivot pin through o with a chamfered head at both ends."""
        out["alu"].append(turned("pin", o, axis, [(0.0010, -half - 0.0009), (0.0020, -half - 0.0009), (0.0024, -half - 0.0005), (0.0024, half + 0.0005),
                                                  (0.0020, half + 0.0009), (0.0010, half + 0.0009), (0.0008, half + 0.0004)], seg=24))

    y_out = -0.0790
    A, B = X3((hub[0] - 0.0105, hub[1] - 0.0300), -0.0765), X3((guide[0] - 0.0060, guide[1] + 0.0150), -0.0690)   # outer link
    inn = Vector((0, 0.0125, 0))                                                                                  # -> inner link
    pax = Vector((-(B - A).z, 0, (B - A).x)).normalized()        # pivot axis: in the side plane, across the links
    knuckle = [cyl("knuckleB", None, X3(hub, y_out), 0.0140, 0.0050, edge=0.0015),
               sweep("neck", None, [X3(hub, y_out + 0.0005), X3((hub[0] - 0.0085, hub[1] - 0.0150), y_out + 0.0010), A + inn / 2 + Vector((0.0006, 0, 0.0030))],
                     ((0, 0.0110), (1, 0.0115)), wy_keys=((0, 1.0), (1, 1.0)), wz_keys=((0, 0.40), (0.45, 0.46), (1, 0.80)), expo=3.2, n=40, ring=48, side=X1),
               sweep("headB", None, [A + inn / 2 - pax * 0.0110, A + inn / 2 + pax * 0.0110], ((0, 0.0058),), wy_keys=((0, 1.55),), expo=3.0, n=16, ring=48)]
    out["carbon"].append(fuse(F, "RearDerailleur", knuckle, [cyl("cutAxle", None, X3(hub, y_out - 0.0052), 0.0085, 0.0014)], 5000, voxel=0.0006, fillet=10, melt=3))
    out["alu"].append(turned("hangerBolt", X3(hub, y_out - 0.0050), Vector((0, -1, 0)), [(0.0083, -0.0015), (0.0079, -0.0002), (0.0050, -0.0002), (0.0044, -0.0008), (0.0044, -0.0030)], hex_from=4))
    for o, tag, t in ((Vector(), "Outer", 0.0034), (inn, "Inner", 0.0026)):
        ob, recess = link("rdLink", A + o, B + o, pax, (0.0135, 0.0120), t)
        out["gunmetal"].append(fuse(F, "rdLink" + tag, [ob], [recess], 2500 if tag == "Outer" else 900, voxel=0.0004, fillet=2, melt=2))
        for p, w in ((A + o, 0.0135), (B + o, 0.0120)):
            pin(p, pax, w)
    # lower knuckle: a head between the links, running into the barrel with the cage spring
    y0, y1 = -0.0725, cy - 0.0078
    lower_k = [cyl("barrel", None, X3(guide, (y0 + y1) / 2), 0.0140, (y1 - y0) / 2, edge=0.0018),
               sweep("headP", None, [B + inn / 2 - pax * 0.0095, B + inn / 2 + pax * 0.0095], ((0, 0.0056),), wy_keys=((0, 1.55),), expo=3.0, n=16, ring=48),
               sweep("web", None, [B + inn / 2, X3(guide, (B + inn / 2).y)], ((0, 0.0100), (1, 0.0120)), wz_keys=((0, 0.75),), expo=3.0, n=16, ring=48, side=X1)]
    grooves = [plate("groove", [polar(guide, 0.0170, 2 * math.pi * k / 64) for k in range(64)], y1 - 0.0036, y1 - 0.0026, (guide, 0.0132)),
               cyl("cutCap", None, X3(guide, y0 - 0.0010), 0.0098, 0.0018)]
    out["carbon"].append(fuse(F, "RearDerailleurP", lower_k, grooves, 5000, voxel=0.0005, fillet=8, melt=2))
    out["gunmetal"].append(turned("pivotCap", X3(guide, y0), Vector((0, -1, 0)), [(0.0096, -0.0008), (0.0093, 0.0001), (0.0088, 0.0004), (0.0034, 0.0004), (0.0029, 0.0000), (0.0029, -0.0006)], hex_from=4))
    # cage: plates running tangentially around both pulleys, the outer one with a window
    a = math.radians(deg - 90)
    e, f = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    P = lambda u, v: (guide[0] + e[0] * u + f[0] * v, guide[1] + e[1] * u + f[1] * v)

    def cage_outline(r0, r1, waist, n=24):
        ends = [[(c + r * math.cos(t), r * math.sin(t)) for t in (math.radians(lo + (hi - lo) * k / n) for k in range(n + 1))]
                for c, r, lo, hi in ((0, r0, 75, 285), (0.072, r1, -105, 105))]
        w = lambda k: (0.014 + 0.044 * k, waist + 0.0035 * abs(2 * k - 1) ** 2)
        side = [w(k / 8) for k in range(9)]
        return [P(u, v) for u, v in ends[0] + [(u, -v) for u, v in side] + ends[1] + side[::-1]]

    def rounded(u, hw, hh, m=40):
        return [P(u + math.copysign(abs(math.cos(t)) ** 0.6, math.cos(t)) * hw, math.copysign(abs(math.sin(t)) ** 0.6, math.sin(t)) * hh)
                for t in (2 * math.pi * k / m for k in range(m))]
    for d, tag in ((-0.0062, "Outer"), (0.0062, "Inner")):
        y = cy + d
        cuts = [plate("window", rounded(0.0375, 0.0130, 0.0042), y - 0.01, y + 0.01)]
        if tag == "Outer":                         # shallow dish around the tension pulley's bolt
            cuts.append(disc("dish", tension, 0.0085, y - 0.0050, y - 0.0006))
        ob = plate("cagePlate", cage_outline(0.0165, 0.0150, 0.0082), y - 0.0011, y + 0.0011)
        out["carbon"].append(fuse(F, "rdCage" + tag, [ob], cuts, 3000 if tag == "Outer" else 1500, voxel=0.0004, fillet=1, melt=1))
    for i, c in ((2, guide), (3, tension)):
        out["black"].append(sprocket("pulley", c, PULLEY, cy, 0.0022, 0.0060, phase(i, PULLEY)))
        out["alu"].append(disc("pulleyBearing", c, 0.0068, cy - 0.0024, cy + 0.0024, 32))
        out["black"].append(disc("pulleyAxle", c, 0.0036, cy - 0.0060, cy + 0.0060, 24))
        out["alu"].append(turned("pulleyBolt", X3(c, cy + 0.0072), Vector((0, 1, 0)), [(0.0038, -0.0010), (0.0038, 0.0006), (0.0034, 0.0010), (0.0002, 0.0010)], seg=32))
    out["alu"].append(turned("pulleyBolt", X3(tension, cy - 0.0068), Vector((0, -1, 0)), [(0.0046, -0.0004), (0.0046, 0.0010), (0.0041, 0.0015), (0.0024, 0.0015), (0.0021, 0.0011), (0.0021, -0.0002)], hex_from=4, seg=48))

    # ---- front derailleur: a polished cage around the chain where it leaves the big ring,
    # tall in front and running out to a slim tail, hung on two links from a motor housing beside the seat tube
    arc, LEN, W, TH = segs[0][0], 0.090, 0.0060, 0.0012
    ease = lambda x: (lambda x: x * x * (3 - 2 * x))(min(max(x, 0), 1))
    height = lambda u: 0.0062 + 0.0170 * (1 - u) ** 1.7 - 0.0110 * max(0, 1 - u / 0.14) ** 2
    lower = lambda u: 0.0036 - 0.0082 * ease((u - 0.20) / 0.55)

    def on_cage(u, v, y):
        """Point at fraction u along the cage, v above the chain, y from its middle."""
        q = arc - 0.022 + LEN * u
        p, r = along(segs, q), along(segs, q + 0.0005)
        t = complex(r[0] - p[0], r[1] - p[1])
        o = complex(p[0], p[1]) + t / abs(t) * -1j * v
        return Vector((o.real, p[2] + y, o.imag))

    def section(u):                                # upside-down U: outer plate, roof, inner plate
        hi, lo = height(u), lower(u)
        ring = []
        for d in (0, TH):
            w, h, r = W - d, hi - d, 0.0026 - d
            side = [(lo + (h - r - lo) * k / 6, -w - 0.0010 * math.sin(math.pi * k / 6)) for k in range(7)]
            side += [(h - r + r * math.sin(a), -w + r - r * math.cos(a)) for a in (math.radians(b) for b in (22.5, 45, 67.5, 90))]
            side += [(h - r + r * math.cos(a), w - r + r * math.sin(a)) for a in (math.radians(b) for b in (0, 22.5, 45, 67.5, 90))]
            side.append((lo - 0.0020, w))
            ring += side if d == 0 else side[::-1]
        return [on_cage(u, v, y) for v, y in ring]
    us = [k / 60 for k in range(61)]
    cage = solid("fdCage", [section(u) for u in us])
    out["alu"].append(mesh("fdCage", [v.co.copy() for v in cage.data.vertices], [tuple(p.vertices) for p in cage.data.polygons]))
    # dark skid plate let into the lower half of the outer plate
    skid = []
    for k in range(41):
        u, bow = 0.24 + 0.52 * k / 40, math.sin(math.pi * k / 40) ** 0.6
        base = lower(u) + 0.0012
        skid.append([on_cage(u, base + v * (0.0002 + 0.0042 * bow), y) for v, y in ((0, -W + 0.0002), (0, -W - 0.0009), (0.5, -W - 0.0014), (1, -W - 0.0014), (1, -W + 0.0002))])
    out["black"].append(mesh("fdSkid", [p for r in skid for p in r],
                             [(5 * a + b, 5 * a + (b + 1) % 5, 5 * a + 5 + (b + 1) % 5, 5 * a + 5 + b) for a in range(40) for b in range(5)] + [tuple(range(5)), tuple(range(200, 205))]))

    roof = on_cage(0.46, height(0.46), 0)
    low = [roof + Vector((0, y, z)) for y, z in ((-0.0030, 0.0062), (0.0095, 0.0050))]      # pivots: outer, inner link
    swing = Vector((-0.0020, 0.0165, 0.0190))
    high = [p + swing for p in low]
    # motor housing on the seat tube's drive side: a tapered block along the bike, over the links
    zc = high[1].z + 0.0060
    at = lambda z: F["st_on"]((z - bb[1]) / F["st_dir"].z / F["ST_LEN"])
    st, fz = at(zc), (zc - bb[1]) / F["st_dir"].z / F["ST_LEN"]
    half = F["lerp_key"](F["ST_R"], fz) * F["lerp_key"](F["ST_WY"], fz)
    yi, yo_ = -half + 0.0010, high[0].y - 0.0035
    mid, wide = (yi + yo_) / 2, abs(yi - yo_) / 2
    x0, x1 = min(st.x - 0.0040, roof.x - 0.0240), roof.x + 0.0150
    housing = [sweep("fdBody", None, [Vector((x0, mid, zc + 0.0030)), Vector(((x0 + x1) / 2, mid, zc + 0.0020)), Vector((x1, mid, zc - 0.0015))], ((0, wide),),
                     wy_keys=((0, 0.80), (0.12, 0.96), (0.75, 1.0), (1, 0.82)), wz_keys=((0, 0.0095 / wide), (0.15, 0.0125 / wide), (0.7, 0.0115 / wide), (1, 0.0080 / wide)),
                     expo=3.6, n=50, ring=64),
               sweep("fdLug", None, [high[0] + X1 * -0.0085 + Vector((0, 0.0063, 0.0015)), high[0] + X1 * 0.0085 + Vector((0, 0.0063, 0.0015))],
                     ((0, 0.0046),), wy_keys=((0, 2.0),), expo=3.0, n=12, ring=48),
               sweep("fdMount", None, [Vector((st.x + 0.0020, -half + 0.0040, zc)), Vector((st.x + 0.0050, mid, zc))], ((0, 0.0110),), wz_keys=((0, 0.90),), expo=3.2, n=12, ring=48, side=X1)]
    # parting line of the lid and a shallow panel on the outer face
    seam = [plate("fdSeam", [(x0 + 0.0085 + dx, zc + dz) for dx, dz in ((0, -0.03), (0.0008, -0.03), (0.0008, 0.03), (0, 0.03))], yo_ - 0.004, yo_ + 0.0010),
            sweep("fdPanel", None, [Vector(((x0 + x1) / 2 + 0.0040, yo_ - 0.0040, zc + 0.0012)), Vector(((x0 + x1) / 2 + 0.0040, yo_ + 0.0007, zc + 0.0012))], ((0, 0.0125),), wz_keys=((0, 0.46),), expo=4, n=6, ring=48, side=X1)]
    out["carbon"].append(fuse(F, "FrontDerailleur", housing, seam, 6000, voxel=0.0005, fillet=6, melt=2))
    foot = sweep("fdFoot", None, [roof + Vector((-0.0125, 0.0030, 0.0022)), roof + Vector((0.0125, 0.0030, 0.0022))], ((0, 0.0042),), wy_keys=((0, 2.1),), expo=3.0, n=12, ring=48)
    ears = [sweep("fdEar", None, [p - X1 * 0.0070, p + X1 * 0.0070], ((0, 0.0034),), n=8, ring=32) for p in low]
    out["carbon"].append(fuse(F, "fdBracket", [foot] + ears, [disc("cutNone", (roof.x, roof.z + 0.5), 0.004, -0.1, -0.09, 12)], 2500, voxel=0.0005, fillet=6, melt=2))
    for p, q, w, tag in ((low[0], high[0], (0.0125, 0.0115), "Outer"), (low[1], high[1], (0.0110, 0.0110), "Inner")):
        ob, recess = link("fdLink", q, p, X1, w[::-1], 0.0028)
        out["gunmetal"].append(fuse(F, "fdLink" + tag, [ob], [recess], 1800, voxel=0.0004, fillet=2, melt=2))
        pin(p, X1, w[0])
        pin(q, X1, w[1])
    # clamp band around the seat tube (its own section, a touch larger), closed by a bolt in front;
    # the aero seat tube carries the housing on a bonded plate instead
    if not F["AERO"]:
        d = 0.0065 / F["ST_LEN"]
        k = lambda keys: F["lerp_key"](F[keys], fz)
        band = sweep("fdBand", None, [F["st_on"](fz - d), F["st_on"](fz + d)], ((0, k("ST_R") + 0.0010), (0.12, k("ST_R") + 0.0022), (0.88, k("ST_R") + 0.0022), (1, k("ST_R") + 0.0010)),
                     wy_keys=((0, k("ST_WY")),), wz_keys=((0, k("ST_WZ")),), n=20, ring=96)
        F["shade"](band)
        band.data.set_sharp_from_angle(angle=math.radians(40))
        out["black"].append(band)
    # fixing bolt through the housing into the seat tube, and the two limit screws on top
    out["alu"].append(turned("fdClamp", Vector((x0 + 0.0043, mid - wide * 0.90, zc + 0.0028)), Vector((0, -1, 0)), [(0.0036, -0.0030), (0.0036, 0.0008), (0.0031, 0.0013), (0.0021, 0.0013), (0.0018, 0.0009), (0.0018, -0.0006)], hex_from=4, seg=48))
    for dx, dz in ((-0.0060, 0.0006), (0.0020, 0)):
        out["alu"].append(turned("fdScrew", Vector((roof.x + dx, mid, zc + 0.0124 + dz)), up3, [(0.0022, -0.0030), (0.0022, 0.0006), (0.0018, 0.0010), (0.0012, 0.0010), (0.0010, 0.0006), (0.0010, -0.0002)], hex_from=4, seg=36))

    # ---- flat-mount brake calipers over the rotors: on the left chainstay and fork blade
    F["frame_parts"](), F["fork_parts"]()          # fills SECTIONS
    for axle_at, part, away in ((F["rear_hub"], "chainStayR", Vector((0, 0, 1))), (F["front_hub"], "forkBladeR", Vector((-1, 0, 0)))):
        sec = F["SECTIONS"][part]
        i = min(range(1, len(sec) - 1), key=lambda k: abs((sec[k][0] - axle_at).xz.length - 0.066))
        o = sec[i][0]
        t = sec[i + 1][0] - sec[i - 1][0]
        t = Vector((t.x, 0, t.z)).normalized()
        if t.dot(o - axle_at) < 0:
            t = -t                                 # away from the axle
        nrm = (away - t * away.dot(t)).normalized()
        foot = o + nrm * max((p - o).dot(nrm) for p in sec[i][1])
        rotor = ROTOR_Y[part]
        lo, hi = rotor - 0.0115, max(rotor + 0.0135, o.y + 0.004)
        c = Vector((foot.x, (lo + hi) / 2, foot.z)) + nrm * 0.0085
        wide = (hi - lo) / 2
        body = [sweep("caliper", None, [c - t * 0.030, c + t * 0.030], ((0, 0.0085), (0.3, 0.0110), (0.7, 0.0110), (1, 0.0085)),
                      wy_keys=((0, wide / 0.0110),), expo=3.4, n=40, ring=64),
                cyl("piston", None, Vector((c.x, rotor + 0.0030, c.z)) + nrm * 0.0015, 0.0115, 0.0155, edge=0.0015)]
        slot = disc("rotorSlot", (axle_at.x, axle_at.z), 0.0815, rotor - 0.0017, rotor + 0.0017, 96)
        out["carbon"].append(fuse(F, "Caliper", body, [slot], 5000, fillet=8, melt=3))
        for d in (-0.021, 0.021):                  # mounting bolts
            b = Vector((c.x, hi - 0.0060, c.z)) + t * d + nrm * 0.0082
            out["alu"].append(turned("mountBolt", b, nrm, [(0.0036, -0.0030), (0.0036, 0.0008), (0.0031, 0.0013), (0.0021, 0.0013), (0.0018, 0.0010), (0.0018, -0.0006)], hex_from=4, seg=48))
        hose = [c + t * 0.026 + nrm * 0.002, c + t * 0.044 + nrm * 0.003, foot + t * 0.064 + nrm * 0.001, foot + t * 0.078 - nrm * 0.008]
        hose = [Vector((p.x, y, p.z)) for p, y in zip(hose, (o.y - 0.004, o.y - 0.003, o.y - 0.002, o.y - 0.001))]
        out["black"].append(sweep("hose", None, hose, ((0, 0.0024),), n=30, ring=16))
        F["shade"](out["black"][-1])
    return out
