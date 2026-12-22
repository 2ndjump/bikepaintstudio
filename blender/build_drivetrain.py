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


def mesh(name, verts, faces):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(35))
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
    return plate(name, out, y - thick / 2, y + thick / 2, (c, hole))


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
    total = sum(l for l, _ in segs)
    pts = [along(segs, total * i / links) for i in range(links)]
    verts, faces = [], []

    def add(o, t, n, outline, y0, y1, caps=True):
        b, k = len(verts), len(outline)
        side = Vector((0, 1, 0))
        for y in (y0, y1):
            verts.extend(o + t * u + n * v + side * y for u, v in outline)
        faces.extend((b + j, b + (j + 1) % k, b + k + (j + 1) % k, b + k + j) for j in range(k))
        if caps:
            faces.extend((tuple(range(b, b + k)), tuple(range(b + k, b + 2 * k))))

    circle = lambda r, seg: [(r * math.cos(2 * math.pi * j / seg), r * math.sin(2 * math.pi * j / seg)) for j in range(seg)]
    for i in range(links):
        a, b = (Vector((p[0], p[2], p[1])) for p in (pts[i], pts[(i + 1) % links]))
        t = (b - a).normalized()
        n = Vector((-t.z, 0, t.x)).normalized()
        h = (b - a).length
        r = 0.0041
        shape = [(r * math.cos(x), r * math.sin(x)) for x in (math.radians(d) for d in (75, 120, 160, 200, 240, 285))] + [(h / 2, -0.0031)]
        shape += [(h - u, -v) for u, v in shape[:6]] + [(h / 2, 0.0031)]
        inner, outer = (0.0012, 0.0020), (0.0021, 0.0029)
        y0, y1 = outer if i % 2 else inner
        add(a, t, n, shape, y0, y1)
        add(a, t, n, shape, -y1, -y0)
        add(a, t, n, circle(0.0038, 10), -0.0012, 0.0012, caps=False)
        add(a, t, n, circle(0.0018, 8), -0.0032, 0.0032)
    return mesh("chain", verts, faces)


# ---------------------------------------------------------------- build
def build(F, fuse, solid, gravel):
    sweep, turned, cyl = F["sweep"], F["turned"], F["cylinder_y"]
    X3 = lambda p, y: Vector((p[0], y, p[1]))
    bb, hub = (F["BB"].x, F["BB"].z), (F["rear_hub"].x, F["rear_hub"].z)
    big, small = RINGS[gravel]
    cogs = COGS[gravel]
    ry, cy = -RING_Y[gravel], -(COG_Y - COG_ON * COG_STEP)
    guide = (hub[0] + 0.012, hub[1] - 0.081)
    out = {k: [] for k in ("carbon", "black", "alu", "steel", "darkSteel")}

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
    out["steel"].append(chain(segs, links))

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
        parts = [sweep("arm", None, path, ((0, 0.0145), (0.4, 0.0115), (0.8, 0.0110), (1, 0.0125)), wz_keys=((0, 0.48),), expo=2.8,
                       n=60, ring=48, side=Vector((0, 0, 1))),
                 cyl("bossBB", None, path[0], 0.0190, 0.0075, edge=0.0015), cyl("bossPedal", None, path[-1], 0.0130, 0.0066, edge=0.0015)]
        if s < 0:
            for k in range(4):
                a = math.radians(45 + 90 * k)
                post = polar(bb, pitch_r(small) - 0.0065, a)
                out["alu"].append(disc("ringBolt", post, 0.0042, ry - (0.0010 if F["AERO"] else 0.0068), ry + 0.0085, 24))
                if F["AERO"]:
                    continue
                tip = polar((0, 0), pitch_r(big) - 0.0125, a)
                parts.append(sweep("spider", None, [axle(-yo - 0.0065), F["BB"] + Vector((tip[0], -yo - 0.0036, tip[1]))],
                                   ((0, 0.0150), (0.6, 0.0085), (1, 0.0080)), wz_keys=((0, 0.35), (1, 0.30)), expo=3.0, n=30, ring=40,
                                   side=Vector((-math.sin(a), 0, math.cos(a)))))
                out["alu"].append(disc("ringBolt", polar(bb, pitch_r(big) - 0.0125, a), 0.0036, ry - 0.0068, ry - 0.0010, 24))
            if F["AERO"]:                          # closed, slightly domed ring instead of the four arms
                R = pitch_r(big) - 0.0085
                dome = [(R, 0.0012), (R, -0.0022)] + [(R * (1 - k / 12), -0.0024 - 0.0046 * (1 - (1 - k / 12) ** 2)) for k in range(1, 11)]
                parts.append(solid("aeroRing", [[Vector((*polar((bb[0], 0), r, 2 * math.pi * q / 128), 0)).xzy + Vector((0, ry + y, bb[1])) for q in range(128)] for r, y in dome]))
        face = s * (ys[0] + 0.0075)
        out["carbon"].append(fuse(F, "Crank", parts, [cyl("cutBolt", None, axle(face), 0.0105, 0.0020)], 14000, fillet=14, melt=4))
        out["alu"].append(turned("crankBolt", axle(face), Vector((0, s, 0)), [(0.0104, -0.0021), (0.0100, -0.0008), (0.0060, -0.0008), (0.0050, -0.0014), (0.0050, -0.0040)], hex_from=4))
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

    # ---- rear derailleur, mounted straight on the axle
    y_out = -0.0790
    down = Vector((1, 0, 0))
    body = [cyl("knuckleB", None, X3(hub, y_out), 0.0140, 0.0050, edge=0.0015),
            sweep("link", None, [X3(hub, y_out), X3((hub[0] - 0.010, hub[1] - 0.034), y_out), X3((guide[0] - 0.006, guide[1] + 0.014), y_out + 0.006),
                                 X3(guide, -0.0640)], ((0, 0.0105), (0.45, 0.0125), (1, 0.0125)), wz_keys=((0, 0.50), (0.5, 0.75), (1, 0.8)),
                  expo=2.8, n=50, ring=48, side=down),
            cyl("knuckleP", None, X3(guide, (cy - 0.0085 - 0.0720) / 2), 0.0145, (0.0720 + cy - 0.0085) / 2, edge=0.0015)]
    out["carbon"].append(fuse(F, "RearDerailleur", body, [cyl("cutAxle", None, X3(hub, y_out - 0.0052), 0.0070, 0.0014)], 9000, fillet=14, melt=4))
    out["alu"].append(turned("hangerBolt", X3(hub, y_out - 0.0050), Vector((0, -1, 0)), [(0.0069, -0.0015), (0.0065, -0.0004), (0.0040, -0.0004), (0.0035, -0.0008), (0.0035, -0.0024)], hex_from=4))
    # cage: a waisted plate on each side of the pulleys
    a = math.radians(deg - 90)
    e, f = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    P = lambda u, v: (guide[0] + e[0] * u + f[0] * v, guide[1] + e[1] * u + f[1] * v)
    cage = [P(0.0125 * math.cos(t), 0.0125 * math.sin(t)) for t in (math.radians(d) for d in range(60, 301, 15))]
    cage += [P(0.036, -0.0065)] + [P(0.072 + 0.0115 * math.cos(t), 0.0115 * math.sin(t)) for t in (math.radians(d) for d in range(-120, 121, 15))] + [P(0.036, 0.0065)]
    for d in (-0.0058, 0.0058):
        out["black"].append(plate("cage", cage, cy + d - 0.0008, cy + d + 0.0008))
    for i, c in ((2, guide), (3, tension)):
        out["black"].append(sprocket("pulley", c, PULLEY, cy, 0.0020, 0.0040, phase(i, PULLEY)))
        out["alu"].append(disc("pulleyBolt", c, 0.0042, cy - 0.0072, cy + 0.0072, 24))

    # ---- front derailleur: cage plates along the chain where it leaves the big ring
    arc = segs[0][0]
    qs = [arc - 0.030 + 0.066 * k / 30 for k in range(31)]
    edge = []
    for q in qs:
        p, r = along(segs, q), along(segs, q + 0.0005)
        t = complex(r[0] - p[0], r[1] - p[1])
        t /= abs(t)
        edge.append((complex(p[0], p[1]), t * -1j, p[2]))      # -1j: away from the ring
    strip = lambda lo, hi: [((c + m * hi).real, (c + m * hi).imag) for c, m, _ in edge] + [((c + m * lo).real, (c + m * lo).imag) for c, m, _ in edge[::-1]]
    ymid = edge[15][2]
    for d, lo, hi in ((-0.0056, -0.0030, 0.0085), (0.0056, -0.0050, 0.0105)):
        out["black"].append(plate("fdCage", strip(lo, hi), ymid + d - 0.0006, ymid + d + 0.0006))
    for k in (3, 27):
        c, m, _ = edge[k]
        t = m * 1j
        out["black"].append(plate("fdBridge", [((c + m * v + t * u).real, (c + m * v + t * u).imag) for u, v in ((-0.004, 0.0070), (0.004, 0.0070), (0.004, 0.0082), (-0.004, 0.0082))],
                                  ymid - 0.0060, ymid + 0.0060))
    c, m, _ = edge[14]
    top = c + m * 0.0155
    st = F["st_on"](((top.imag + 0.006) - bb[1]) / F["st_dir"].z / F["ST_LEN"])
    half = F["lerp_key"](F["ST_R"], 0.25) * F["lerp_key"](F["ST_WY"], 0.25)
    block = [sweep("fdBody", None, [Vector((st.x, -half + 0.003, st.z)), Vector((st.x + 0.002, -half - 0.012, st.z + 0.001)),
                                    Vector((top.real, ymid + 0.004, top.imag)), Vector((top.real, ymid - 0.0055, top.imag))],
                   ((0, 0.0105), (0.4, 0.0095), (1, 0.0065)), wz_keys=((0, 1.0), (0.4, 0.85), (1, 0.55)), expo=2.8, n=50, ring=48, side=Vector((1, 0, 0)))]
    tail = c + m * 0.0080
    block.append(sweep("fdFoot", None, [Vector((top.real, ymid + 0.002, top.imag)), Vector((tail.real, ymid + 0.0055, tail.imag))],
                       ((0, 0.0060),), wz_keys=((0, 0.45),), expo=2.8, n=16, ring=40, side=Vector((1, 0, 0))))
    out["carbon"].append(fuse(F, "FrontDerailleur", block, [disc("cutNone", (top.real, top.imag + 0.5), 0.004, -0.1, -0.09, 12)], 5000, fillet=10, melt=3))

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
