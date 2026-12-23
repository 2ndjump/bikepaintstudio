"""Frame + fork generator for Blender 5.x, in four variants (56cm):
discipline "gravel" | "road" (geometry, tire size, clearances) x style
"classic" | "aero" (tube profiles). Set VARIANT in the exec namespace
(e.g. "road_aero"); default "gravel_classic".

Builds every tube as a closed tapered/oval sweep, fuses them through an SDF
grid with a fillet pass (one seamless shell, "aus einem Guss"), machines the
bearing seats, axle pockets and tube openings out of it, then tags each face with the zone material of the nearest tube (zone ids match the three.js app).

Axes: +X forward, +Z up, +Y lateral. Units: meters. Tires touch z=0.
"""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.kdtree import KDTree

D2R = math.pi / 180

VARIANT = globals().get("VARIANT", "gravel_classic")
DISCIPLINE, STYLE = VARIANT.split("_")
AERO = STYLE == "aero"

# ---------------------------------------------------------------- geometry (56cm)
GEO = {
    # 700x40c gravel: slack front, long stays, roomy clearances
    "gravel": dict(WHEEL_R=0.350, TIRE_W=0.040, BB_DROP=0.072, STA=73.5, HTA=71.5, ST_LEN=0.540,
                   REACH=0.385, HT_LEN=0.130, CS_LEN=0.425, RAKE=0.050, FORK_A2C=0.403,
                   CROWN_D=0.032, STAY_W=1.0, CLEAR=0.012, DT_TOP=0.25),
    # 700x28c road race: steep front, short stays, tight clearances
    "road": dict(WHEEL_R=0.3385, TIRE_W=0.028, BB_DROP=0.070, STA=73.5, HTA=73.0, ST_LEN=0.540,
                 REACH=0.390, HT_LEN=0.150, CS_LEN=0.408, RAKE=0.045, FORK_A2C=0.372,
                 CROWN_D=0.024, STAY_W=0.86, CLEAR=0.007, DT_TOP=0.40),
}[DISCIPLINE]
WHEEL_R = GEO["WHEEL_R"]          # outer tire radius
TIRE_W = GEO["TIRE_W"]
BB_DROP = GEO["BB_DROP"]
STA, HTA = GEO["STA"] * D2R, GEO["HTA"] * D2R
ST_LEN = GEO["ST_LEN"]           # BB -> seat tube top
REACH = GEO["REACH"]
HT_LEN = GEO["HT_LEN"]
CS_LEN = GEO["CS_LEN"]
RAKE = GEO["RAKE"]
FORK_A2C = GEO["FORK_A2C"]       # axle-to-crown (axle -> crown race), sets tire clearance
CROWN_D = GEO["CROWN_D"]         # crown depth below the crown race
STAY_W = GEO["STAY_W"]           # lateral spread of the rear stays (1 = gravel mud room)
CLEAR = GEO["CLEAR"]             # min tire -> seat tube gap the aero cut-out keeps
DT_TOP = GEO["DT_TOP"]           # down tube attach height on the head tube (0 = bottom)
HALF_REAR = 0.066        # 142mm thru-axle, stay centerline
HALF_FRONT = 0.056       # 100mm thru-axle
DROP_HALF_REAR = 0.0065  # half thickness of the dropout bosses (lateral)
DROP_HALF_FRONT = 0.0080
BB_HALF = 0.0445         # half width of the BB shell
BB_FACE = 0.0440         # machined shell face the bearings sit in
BB_BORE = 0.0205         # 41mm press-fit bore
POCKET_R, POCKET_D = 0.0112, 0.0022      # thru-axle pocket in the dropouts' outer faces
HT_BORE_D = 0.010        # headset bearing seat depth

BBZ = WHEEL_R - BB_DROP
BB = Vector((0, 0, BBZ))
def P(x, y, z):  # helper: coords relative to BB
    return Vector((x, y, z)) + BB

st_dir = Vector((-math.cos(STA), 0, math.sin(STA)))
ht_up = Vector((-math.cos(HTA), 0, math.sin(HTA)))
fwd_n = Vector((math.sin(HTA), 0, math.cos(HTA)))           # perpendicular to steering axis, forward
# Stack follows from the fork length: both hubs sit at BB_DROP above the BB.
CROWN_RACE = 0.04 * HT_LEN + 0.001                            # head tube bottom -> crown race
FORK_AXIAL = math.sqrt(FORK_A2C**2 - RAKE**2)                 # A2C measured along the steering axis
STACK = BB_DROP + ht_up.z * (HT_LEN + CROWN_RACE + FORK_AXIAL) - fwd_n.z * RAKE
ht_top = P(REACH, 0, STACK)
ht_bot = ht_top - ht_up * HT_LEN
rear_hub = P(-math.sqrt(CS_LEN**2 - BB_DROP**2), 0, BB_DROP)
front_hub = ht_bot - ht_up * (CROWN_RACE + FORK_AXIAL) + fwd_n * RAKE

def st_at(f):
    return BB + st_dir * (ST_LEN * f)
st_fwd = Vector((math.sin(STA), 0, math.cos(STA)))           # perpendicular to the seat tube, forward

def st_cutout(fs, rear_extent):
    """Seat tube control points, pushed forward wherever the tube's rear face
    (rear_extent(f) behind the centreline) would come closer than CLEAR to the
    rear tire: the wheel cut-out of aero / short-stay frames."""
    pts = []
    for f in fs:
        p = st_at(f)
        for _ in range(6):
            gap = (p - st_fwd * rear_extent(f) - rear_hub).length - WHEEL_R - CLEAR
            if gap >= 0 or f == 0:
                break
            p = p + st_fwd * (-gap)
        pts.append(p)
    return pts
def ht_at(f):  # 0 = bottom, 1 = top
    return ht_bot + ht_up * (HT_LEN * f)

# ---------------------------------------------------------------- sweep builder
def catmull(pts, n):
    """Smooth sample through control points (centripetal-ish uniform Catmull-Rom)."""
    if len(pts) == 2:
        return [pts[0].lerp(pts[1], i / (n - 1)) for i in range(n)]
    ext = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]
    segs = len(pts) - 1
    out = []
    for i in range(n):
        u = i / (n - 1) * segs
        k = min(int(u), segs - 1)
        s = u - k
        p0, p1, p2, p3 = ext[k], ext[k + 1], ext[k + 2], ext[k + 3]
        s2, s3 = s * s, s * s * s
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s2 + (-p0 + 3 * p1 - 3 * p2 + p3) * s3))
    return out

def lerp_key(keys, u):
    """keys: list of (u, value) sorted; smoothstep between keys."""
    if u <= keys[0][0]:
        return keys[0][1]
    for (u0, v0), (u1, v1) in zip(keys, keys[1:]):
        if u <= u1:
            s = (u - u0) / (u1 - u0)
            s = s * s * (3 - 2 * s)
            return v0 + (v1 - v0) * s
    return keys[-1][1]

def superellipse(theta, a, b, e):
    c, s = math.cos(theta), math.sin(theta)
    x = a * math.copysign(abs(c) ** (2 / e), c)
    y = b * math.copysign(abs(s) ** (2 / e), s)
    return x, y

TUBES = []  # (zone, samples[(point, radius)]) for zone classification
SECTIONS = {}  # part name -> [(centre, ring points)] for the paint UVs (export_variants.py)

def kamm_tail(x, y, a, b, k):
    """Truncated-airfoil section: rounded nose at +y, tail (−y) narrows and is
    smoothly cut off. k = 0 leaves the section untouched."""
    if k <= 0 or y >= 0:
        return x, y
    t = -y / b
    x *= 1 - 0.38 * k * t ** 1.6
    c = (1 - 0.32 * k) * b
    return x, -c * math.tanh(-y / c)

def sweep(name, zone, ctrl, r_keys, wy_keys=((0, 1.0),), wz_keys=((0, 1.0),), expo=2.0,
          n=60, ring=48, side=Vector((0, 1, 0)), kamm_keys=((0, 0.0),), lead=Vector((1, 0, 0)),
          taper_keys=((0, 0.0),), flat_bottom=False):
    """Closed swept tube. r = base radius, wy = lateral scale, wz = in-plane scale.
    kamm_keys > 0 turns the section into a Kamm-tail airfoil with its nose towards `lead`.
    taper_keys > 0 narrows the section laterally towards its -nrm side (egg shape).
    flat_bottom = (b0, b1) (straight ctrl only) shifts each section along nrm so its
    -nrm edge runs straight from b0 below the first to b1 below the last control
    point: depth changes only grow the +nrm side."""
    pts = catmull([Vector(p) for p in ctrl], n)
    bm = bmesh.new()
    rings = []
    samples = []
    for i, p in enumerate(pts):
        u = i / (n - 1)
        tng = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        lat = (side - tng * side.dot(tng)).normalized()
        nrm = tng.cross(lat).normalized()
        if any(v > 0 for _, v in kamm_keys) and nrm.dot(lead) < 0:
            nrm = -nrm
            lat = -lat          # keep the ring winding consistent
        r = lerp_key(r_keys, u)
        a, b = r * lerp_key(wy_keys, u), r * lerp_key(wz_keys, u)
        k = lerp_key(kamm_keys, u)
        tp = lerp_key(taper_keys, u)
        if flat_bottom:
            p = p + nrm * (b - (flat_bottom[0] + (flat_bottom[1] - flat_bottom[0]) * u))
        vs = []
        for j in range(ring):
            x, y = superellipse(2 * math.pi * j / ring, a, b, expo)
            x, y = kamm_tail(x, y, a, b, k)
            x *= 1 - tp * ((b - y) / (2 * b)) ** 1.5
            vs.append(bm.verts.new(p + lat * x + nrm * y))
        rings.append(vs)
        samples.append((p.copy(), min(a, b), max(a, b)))
    SECTIONS[name] = [(s[0], [v.co.copy() for v in r]) for s, r in zip(samples, rings)]
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(ring):
            bm.faces.new((r0[j], r0[(j + 1) % ring], r1[(j + 1) % ring], r1[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    TUBES.append((zone, samples))
    return ob

def cylinder_y(name, zone, center, r, half_w, ring=64, edge=0.0):
    """Lateral cylinder; edge > 0 rounds both rims (radius drop at the faces)."""
    f = min(0.45, edge * 1.2 / (2 * half_w))     # rounding zone as a fraction of the width
    keys = ((0, r),) if edge == 0 else ((0, r - edge), (f * 0.5, r - edge * 0.25), (f, r),
                                        (1 - f, r), (1 - f * 0.5, r - edge * 0.25), (1, r - edge))
    return sweep(name, zone, [center + Vector((0, -half_w, 0)), center + Vector((0, half_w, 0))],
                 keys, n=8 if edge == 0 else 40, ring=ring, side=Vector((0, 0, 1)))

# ---------------------------------------------------------------- frame tubes
# Every tube flares into its neighbours like a molded carbon frame: the sections
# grow over the last stretch before a joint, the fillet pass rounds what is left.
def S(classic, aero):
    """Pick the tube parameter for the build style."""
    return aero if AERO else classic

FWD = Vector((1, 0, 0))

# Seat tube section (classic: round 31.6 post; aero: deep Kamm-tail airfoil, nose forward)
ST_R = S(((0, 0.021), (0.35, 0.0175), (0.975, 0.0175), (1, 0.0158)),
         ((0, 0.021), (0.35, 0.0165), (0.975, 0.0160), (1, 0.0145)))
ST_WY = S(((0, 1.55), (0.35, 1.05), (1, 1.0)), ((0, 1.55), (0.3, 0.9), (1, 0.85)))
ST_WZ = S(((0, 1.45), (0.2, 1.0)), ((0, 1.15), (0.25, 1.7), (1, 1.6)))
ST_KAMM = S(((0, 0.0),), ((0, 0.0), (0.25, 0.9), (1, 0.9)))

# Head tube section: tapered 1.5" -> 1 1/8", slight waist. Aero: deep fore-aft.
HT_R = ((0, 0.0285), (0.45, 0.0235), (1, 0.0215))
HT_WZ = S(((0, 1.0),), ((0, 1.3), (0.45, 1.4), (1, 1.3)))
HT_KAMM = S(((0, 0.0),), ((0, 0.6),))

def head_split(p):
    """Signed distance of p behind the colour split between the head tube and the
    tubes running into it: a straight line along the head tube's rear face, like masked
    paint. By distance to the tube axes alone the deep down tube would reach
    into the head tube as a lobe."""
    d = p - ht_bot
    f = d.dot(ht_up) / HT_LEN
    bottom, top = (lerp_key(HT_R, e) * lerp_key(HT_WZ, e) * (1 - 0.32 * lerp_key(HT_KAMM, e)) for e in (0, 1))
    return -d.dot(fwd_n) - (bottom + (top - bottom) * f) - 0.0015

def st_rear(f):
    """How far the seat tube's rear face sits behind its centreline at f."""
    k = lerp_key(ST_KAMM, f)
    return lerp_key(ST_R, f) * lerp_key(ST_WZ, f) * (1 - 0.32 * k)

def st_on(f):
    """Point on the (possibly cut-out) seat tube centreline at fraction f."""
    return st_cutout((f,), st_rear)[0]

def seat_split(p):
    """Signed distance of p behind the colour split between the top tube and the seat
    tube: a line along the seat tube's front face, so the top tube's colour doesn't
    wrap around the seat tube. None below the joint, where the split doesn't apply."""
    d = p - BB
    f = d.dot(st_dir) / ST_LEN
    if f < 0.7:
        return None
    front = lerp_key(ST_R, f) * lerp_key(ST_WZ, f)
    return front + 0.0015 - (p - st_on(min(f, 1))).dot(st_fwd)

def frame_parts():
    parts = []
    # Head tube: tapered 1.5" -> 1 1/8", slight waist, extends a few mm past bearings.
    # Aero: deep fore-aft with a Kamm tail the top/down tubes melt into.
    parts.append(sweep("headTube", "headTube", [ht_at(-0.04), ht_at(0.5), ht_at(1.0)],
                       HT_R, wy_keys=S(((0, 1.0),), ((0, 0.95), (1, 0.9))),
                       wz_keys=HT_WZ, kamm_keys=HT_KAMM, expo=S(2.0, 2.3),
                       n=40, ring=64, side=Vector((0, 1, 0)), lead=FWD))
    # Top tube: a straight tube of constant section, slightly taller than wide; only
    # the last few centimetres open into the seat and head tube. Aero: tall and narrow.
    tt_rear = st_on(S(0.915, 0.89))
    tt_front = ht_at(0.80)
    parts.append(sweep("topTube", "topTube",
                       [tt_rear, tt_front], S(((0, 0.0122),), ((0, 0.0115),)),
                       wy_keys=S(((0, 1.25), (0.08, 1.05), (0.9, 1.05), (1, 1.3)),
                                 ((0, 1.1), (0.08, 0.88), (0.9, 0.88), (1, 1.2))),
                       wz_keys=S(((0, 1.45), (0.08, 1.12), (0.9, 1.12), (1, 1.5)),
                                 ((0, 1.75), (0.08, 1.4), (0.9, 1.4), (1, 1.8))),
                       expo=S(2.2, 2.4)))
    # Down tube: straight-sided in the side view. The underside runs straight from just
    # inside the BB shell to the head tube; the depth is constant, so the upper edge is
    # a parallel straight line that meets the seat tube well above the shell (the last
    # 5% only thins inside the seat tube so the end stays hidden) and opens up just
    # before the head tube. The section is
    # widest towards the triangle and narrows downwards, flaring wide into the BB.
    # Aero: deeper, narrower, stronger taper.
    dt_front = ht_at(DT_TOP)
    parts.append(sweep("downTube", "downTube",
                       [BB + Vector((0.0, 0, -0.002)), dt_front],
                       ((0, 0.0265),),
                       wy_keys=S(((0, 1.55), (0.18, 1.25), (0.4, 0.98), (1, 0.98)),
                                 ((0, 1.55), (0.18, 1.1), (0.4, 0.82), (1, 0.85))),
                       wz_keys=S(((0, 1.0), (0.05, 1.15), (0.92, 1.15), (1, 1.3)),
                                 ((0, 1.15), (0.05, 1.3), (0.92, 1.3), (1, 1.45))),
                       taper_keys=S(((0, 0.0), (0.25, 0.15), (0.85, 0.15), (1, 0.05)),
                                    ((0, 0.0), (0.25, 0.4), (0.85, 0.4), (1, 0.15))),
                       flat_bottom=(0.0265 * 0.92, 0.0265 * S(1.15, 1.2)), expo=2.3, n=80, ring=64))
    # Seat tube: round up top (31.6 post), widens laterally at the BB. Aero: airfoil
    # whose tail is cut out around the rear wheel, rising past the top tube as a mast.
    # Short stays push the tube forward where the tire would come too close.
    parts.append(sweep("seatTube", "seatTube", st_cutout((0, 0.17, 0.34, 0.5, 0.75, 1.0), st_rear),
                       ST_R, wy_keys=ST_WY, wz_keys=ST_WZ, kamm_keys=ST_KAMM, expo=S(2.0, 2.3),
                       n=S(60, 80), ring=S(48, 64), lead=FWD))
    # BB shell (86.5 press fit)
    parts.append(cylinder_y("bbShell", "downTube", BB, 0.0272, BB_HALF, edge=0.0040))  # molded BB body, soft rims
    # For the zones it counts as a plain, slightly wider cylinder: the colour split
    # to the chainstays runs around the bearing as a clean circle.
    TUBES[-1] = ("downTube", [(p, 0.031, 0.031) for p, _, _ in TUBES[-1][1]])
    # BB junction: a broad molded gusset that carries the chainstay tops smoothly
    # into the seat tube base (no pinched crease in close-ups)
    parts.append(sweep("bbJunction", "seatTube", [BB + Vector((-0.012, 0, -0.002)), st_on(0.06), st_on(0.13)],
                       ((0, 0.0215), (0.55, 0.0200), (1, 0.0180)),
                       wy_keys=((0, 1.95), (0.5, 1.6), (1, 1.2)),
                       wz_keys=S(((0, 1.3), (1, 1.05)), ((0, 1.6), (0.5, 1.5), (1, 1.05))),
                       expo=2.4, n=30, ring=64))
    # Chainstays + seatstays + dropouts, both sides
    for s, tag in ((1, "R"), (-1, "L")):
        hub = rear_hub + Vector((0, s * HALF_REAR, 0))
        parts.append(sweep(f"chainStay{tag}", "chainStays",
                           [BB + Vector((-0.004, s * 0.031, 0)),
                            P(-0.090, s * 0.047 * STAY_W, 0.010),
                            P(-0.240, s * 0.060 * STAY_W, 0.040),
                            hub + Vector((0.012, 0, -0.003))],
                           ((0, 0.0170), (0.12, 0.0145), (0.4, 0.0115), (1, 0.0085)),
                           wy_keys=((0, 0.8), (0.4, 0.75), (1, 0.85)),
                           wz_keys=((0, 1.62), (0.3, 1.35), (0.85, 1.15), (1, 1.6)), expo=2.4, n=70, ring=40,
                           side=Vector((0, 1, 0))))
        # classic: joins just under the top tube; aero: dropped low, thin flat blades
        ss_top = st_on(S(0.75, 0.62)) + Vector((S(-0.007, -0.014), s * 0.0075, 0))
        mid = hub.lerp(ss_top, 0.82)
        mid.y = s * 0.036 * STAY_W
        parts.append(sweep(f"seatStay{tag}", "seatStays",
                           [hub + Vector((0.004, 0, 0.012)), hub.lerp(ss_top, 0.45) + Vector((0, s * 0.002, 0)), mid, ss_top],
                           S(((0, 0.0085), (0.6, 0.0080), (1, 0.0095)), ((0, 0.0080), (0.6, 0.0072), (1, 0.0088))),
                           wy_keys=S(((0, 0.75), (0.8, 0.8), (1, 1.05)), ((0, 0.62), (0.8, 0.65), (1, 0.85))),
                           wz_keys=S(((0, 1.5), (0.15, 1.15), (0.7, 1.25), (1, 2.0)),
                                     ((0, 1.7), (0.15, 1.5), (0.65, 1.6), (1, 2.3))),
                           expo=2.2, n=70, ring=40, side=Vector((0, 1, 0))))
        # dropout boss: as thick as the stays, rounded faces, wraps the axle
        parts.append(cylinder_y(f"dropout{tag}", "chainStays", hub, 0.0175, DROP_HALF_REAR, edge=0.0025))
    return parts

def fork_parts():
    parts = []
    cd = CROWN_D / 0.032            # crown depth relative to the gravel crown
    for s, tag in ((1, "R"), (-1, "L")):
        tip = front_hub + Vector((0, s * HALF_FRONT, 0))
        # blades grow out of the crown centre: wide at the top, splitting into a "Y"
        top = ht_at(-0.04) - ht_up * 0.015 + Vector((0, s * 0.010, 0))
        sh = top - ht_up * (0.025 + 0.036 * cd) + Vector((0, s * 0.042, 0))
        mid = sh.lerp(tip, 0.5)
        mid.y = s * 0.0565
        # aero blade: deep, narrow Kamm-tail section that relaxes to an oval at the tip
        parts.append(sweep(f"forkBlade{tag}", "fork",
                           [top, sh, mid, tip],
                           ((0, 0.0215), (0.3, 0.0165), (0.5, 0.0150), (0.92, 0.0118), (1, 0.0112)),
                           wy_keys=S(((0, 0.92), (0.33, 0.66), (0.85, 0.68), (1, 0.66)),
                                     ((0, 0.92), (0.33, 0.58), (0.85, 0.6), (1, 0.64))),
                           wz_keys=S(((0, 1.35), (0.33, 1.7), (0.8, 1.65), (1, 1.3)),
                                     ((0, 1.75), (0.33, 2.1), (0.8, 2.05), (1, 1.35))),
                           kamm_keys=S(((0, 0.0), (0.33, 0.75), (0.8, 0.75), (0.97, 0.0)),
                                       ((0, 0.0), (0.33, 0.95), (0.8, 0.95), (0.97, 0.0))),
                           expo=2.2, n=80, ring=48, side=Vector((0, 1, 0))))
        # dropout boss centred on the axle, same width as the blade tip
        parts.append(cylinder_y(f"forkDropout{tag}", "fork", tip, 0.0160, DROP_HALF_FRONT, edge=0.0030))
    # integrated crown: comes out of the head tube a touch slimmer than its bottom section,
    # so the seam is a closed line, and widens laterally to swallow the blade tops
    gap_top = ht_at(-0.04) - ht_up * 0.001
    parts.append(sweep("forkCrown", "fork",
                       [gap_top + ht_up * 0.005, gap_top - ht_up * CROWN_D / 2, gap_top - ht_up * CROWN_D],
                       ((0, 0.0268), (0.12, 0.0279), (0.5, 0.0280), (1, 0.0205)),
                       wy_keys=S(((0, 1.0), (0.5, 1.2), (1, 1.6)), ((0, 0.95), (0.5, 1.2), (1, 1.6))),
                       wz_keys=S(((0, 1.0), (1, 1.1)), ((0, 1.3), (1, 1.25))),
                       kamm_keys=S(((0, 0.0),), ((0, 0.6), (1, 0.4))),
                       expo=S(2.2, 2.3), n=24, ring=64, side=Vector((0, 1, 0)), lead=FWD))
    return parts

# ---------------------------------------------------------------- machined seats + fittings
HT_BORE = S(0.0178, 0.0160)
ST_BORE = 0.80           # seat tube opening relative to its outer section
AXLES = [(hub, s, half + dh) for hub, half, dh in ((rear_hub, HALF_REAR, DROP_HALF_REAR),
                                                   (front_hub, HALF_FRONT, DROP_HALF_FRONT)) for s in (1, -1)]

def st_opening(name, scale, depth):
    """The seat tube's own section, scaled, from `depth` below its top to just above it."""
    f0 = 1 - depth / ST_LEN
    a, b = st_on(f0), st_on(1.0)
    r = lerp_key(ST_R, 1.0) * scale
    return sweep(name, None, [a, b + (b - a).normalized() * 0.004], ((0, r),),
                 wy_keys=((0, ST_WY[-1][1]),), wz_keys=((0, ST_WZ[-1][1]),), kamm_keys=((0, ST_KAMM[-1][1]),),
                 expo=S(2.0, 2.3), n=12, ring=64, lead=FWD)

def frame_cuts():
    """BB bore and faces, axle pockets, headset seat, seat tube opening."""
    cuts = [cylinder_y("cutBB", None, BB, BB_BORE, 0.060, ring=96)]
    for s in (1, -1):
        cuts.append(cylinder_y("cutBBFace", None, BB + Vector((0, s * (BB_FACE + 0.010), 0)), 0.0238, 0.010, ring=96))
    cuts += axle_pockets(AXLES[:2])
    top = ht_at(1.0)
    cuts.append(sweep("cutHeadset", None, [top - ht_up * HT_BORE_D, top + ht_up * 0.01], ((0, HT_BORE),), n=8, ring=96))
    cuts.append(st_opening("cutSeatpost", ST_BORE, 0.030))
    return cuts

def fork_cuts():
    return axle_pockets(AXLES[2:])

def axle_pockets(axles):
    return [cylinder_y("cutAxle", None, hub + Vector((0, s * (y - POCKET_D + 0.010), 0)), POCKET_R, 0.010, ring=64)
            for hub, s, y in axles]

def turned(name, origin, axis, profile, hex_from=None, seg=96):
    """Lathed open surface: profile (r, h along axis from origin). From index
    hex_from on, the rings are hexagons (r = circumradius): a hex socket."""
    axis = axis.normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    bm = bmesh.new()
    rings = []
    for i, (r, h) in enumerate(profile):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            rr = r
            if hex_from is not None and i >= hex_from:
                rr *= math.cos(math.pi / 6) / math.cos(a % (math.pi / 3) - math.pi / 6)
            ring.append(bm.verts.new(origin + axis * h + (u * math.cos(a) + v * math.sin(a)) * rr))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(seg):
            # wound so profiles running outside -> in face along +axis
            bm.faces.new((r0[k], r0[(k + 1) % seg], r1[(k + 1) % seg], r1[k])).smooth = True
    if profile[-1][0] < 0.006:                 # close small ends (socket floors)
        bm.faces.new(rings[-1]).smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.set_sharp_from_angle(angle=30 * D2R)
    return bpy.data.objects.new(name, me)

def fittings():
    """What sits in the machined seats: [(object, "black" | "alu")]. BB and
    headset bearings, seat tube liner, thru-axle heads / threaded inserts."""
    out = []
    for s in (1, -1):
        o, ax = BB + Vector((0, s * BB_FACE, 0)), Vector((0, s, 0))
        # press-fit cup, then the recessed seal; the inner race stands a touch prouder
        out.append((turned("BBCup", o, ax, [(0.0208, -0.004), (0.0208, 0.0004), (0.0204, 0.0008), (0.0190, 0.0008),
                                            (0.0186, 0.0004), (0.0186, -0.0012), (0.0147, -0.0012)]), "black"))
        out.append((turned("BBRace", o, ax, [(0.0147, -0.003), (0.0147, -0.0006), (0.0143, -0.0002), (0.0125, -0.0002),
                                             (0.0121, -0.0006), (0.0121, -0.007)]), "alu"))
    out.append((turned("BBSleeve", BB, Vector((0, 1, 0)), [(0.0121, BB_FACE - 0.007), (0.0121, 0.007 - BB_FACE)]), "black"))
    b = HT_BORE
    out.append((turned("HeadsetSeal", ht_top, ht_up, [(b + 0.0003, -0.006), (b + 0.0003, -0.0014), (b - 0.0004, -0.0008),
                                                      (b - 0.0034, -0.0014), (b - 0.0034, -0.004)]), "black"))
    out.append((turned("HeadsetRace", ht_top, ht_up, [(b - 0.0034, -0.004), (b - 0.0034, -0.0024), (b - 0.0050, -0.0030),
                                                      (b - 0.0056, -0.009)]), "alu"))
    out.append((turned("HeadsetFloor", ht_top, ht_up, [(b, -0.0094), (0.001, -0.0094)]), "black"))
    liner = st_opening("SeatLiner", ST_BORE * 0.97, 0.0285)
    bm = bmesh.new()
    bm.from_mesh(liner.data)
    st_top = st_on(1.0)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=st_top - st_dir * 0.0016,
                           plane_no=st_dir, clear_outer=True)       # open top, 1.6mm below the rim
    bm.to_mesh(liner.data)
    bm.free()
    liner.data.set_sharp_from_angle(angle=40 * D2R)
    liner.data.polygons.foreach_set("use_smooth", [True] * len(liner.data.polygons))
    out.append((liner, "black"))
    for hub, s, y in AXLES:
        o, ax = hub + Vector((0, s * y, 0)), Vector((0, s, 0))
        d = POCKET_D
        if s > 0:      # non-drive side: axle head with a 6mm hex socket
            out.append((turned("AxleHead", o, ax, [(0.0100, -d - 0.0004), (0.0100, 0.0004), (0.0092, 0.0012), (0.0052, 0.0012),
                                                   (0.0046, 0.0006), (0.00346, 0.0006), (0.00346, -0.0018)], hex_from=5), "black"))
        else:          # drive side: threaded alloy insert around the hollow axle end
            out.append((turned("AxleInsert", o, ax, [(0.0114, -d - 0.0004), (0.0114, -0.0006), (0.0110, -0.0002),
                                                     (0.0088, -0.0002), (0.0084, -0.0006), (0.0084, -d - 0.0004)]), "alu"))
            out.append((turned("AxleEnd", o, ax, [(0.0084, -0.0014), (0.0080, -0.0009), (0.0054, -0.0009), (0.0049, -0.0014),
                                                  (0.0049, -0.0021)]), "black"))
    return out

# ---------------------------------------------------------------- fuse via SDF + fillet
def fuse(name, parts, cuts, voxel, fillet_iters, band, smooth_iters=0, melt_iters=0):
    coll = bpy.data.collections.get("_build") or bpy.data.collections.new("_build")
    for p in parts:
        coll.objects.link(p)
    cut_coll = bpy.data.collections.get("_cut") or bpy.data.collections.new("_cut")
    for c in cuts:
        cut_coll.objects.link(c)
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)

    ng = bpy.data.node_groups.new(name + "_fuse", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N = ng.nodes
    L = ng.links
    def sdf_of(collection):
        ci = N.new("GeometryNodeCollectionInfo")
        ci.inputs["Collection"].default_value = collection
        ci.transform_space = 'ORIGINAL'
        real = N.new("GeometryNodeRealizeInstances")
        sdf = N.new("GeometryNodeMeshToSDFGrid")
        sdf.inputs["Voxel Size"].default_value = voxel
        sdf.inputs["Band Width"].default_value = band
        L.new(ci.outputs[0], real.inputs[0])
        L.new(real.outputs[0], sdf.inputs["Mesh"])
        return sdf
    sdf = sdf_of(coll)
    fil = N.new("GeometryNodeSDFGridFillet")
    fil.inputs["Iterations"].default_value = fillet_iters
    tom = N.new("GeometryNodeGridToMesh")
    tom.inputs["Threshold"].default_value = 0.0
    tom.inputs["Adaptivity"].default_value = 0.0
    out = N.new("NodeGroupOutput")
    L.new(sdf.outputs[0], fil.inputs["Grid"])
    # Cut the seats after the fillet pass (it would round their floors off); the
    # curvature pass below then breaks their edges like a machined chamfer.
    diff = N.new("GeometryNodeSDFGridBoolean")
    diff.operation = 'DIFFERENCE'
    shell = fil
    if melt_iters:
        # lets the tubes melt into each other before the seats are machined, so
        # reflections run through the junctions without a ripple
        shell = N.new("GeometryNodeSDFGridMeanCurvature")
        shell.inputs["Iterations"].default_value = melt_iters
        L.new(fil.outputs[0], shell.inputs["Grid"])
    L.new(shell.outputs[0], diff.inputs["Grid 1"])
    L.new(sdf_of(cut_coll).outputs[0], diff.inputs["Grid 2"])
    last = diff
    if smooth_iters:
        # mean-curvature flow evens out the remaining creases where 3+ tubes meet
        mc = N.new("GeometryNodeSDFGridMeanCurvature")
        mc.inputs["Iterations"].default_value = smooth_iters
        L.new(diff.outputs[0], mc.inputs["Grid"])
        last = mc
    L.new(last.outputs[0], tom.inputs["Grid"])
    L.new(tom.outputs[0], out.inputs[0])
    mod = ob.modifiers.new("fuse", "NODES")
    mod.node_group = ng
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    new = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.clear()
    ob.data = new
    bpy.data.meshes.remove(me)
    bpy.data.node_groups.remove(ng)
    for p in parts + cuts:
        bpy.data.meshes.remove(p.data)
    return ob

def assign_zones(ob, zones, tubes):
    """Material index per face = zone of nearest tube surface (distance - radius)."""
    me = ob.data
    me.materials.clear()
    for z in zones:
        me.materials.append(bpy.data.materials.get(z) or bpy.data.materials.new(z))
    zi = {z: i for i, z in enumerate(zones)}
    pts = []
    for zone, samples in tubes:
        if zone not in zi:
            continue
        for k in range(len(samples) - 1):
            p0, rmin0, rmax0 = samples[k]
            p1, _, _ = samples[k + 1]
            for f in (0.0, 0.5):
                pts.append((p0.lerp(p1, f), rmin0, rmax0, zi[zone]))
    kd = KDTree(len(pts))
    for i, (p, *_rest) in enumerate(pts):
        kd.insert(p, i)
    kd.balance()
    idx = [0] * len(me.polygons)
    head = zi.get("headTube")
    for poly in me.polygons:
        best, bz = 1e9, 0
        if head is not None and head_split(poly.center) < 0:
            idx[poly.index] = head
            continue
        for co, i, d in kd.find_n(poly.center, 24):
            _, rmin, rmax, z = pts[i]
            score = d - 0.5 * (rmin + rmax)
            if score < best and z != head:
                best, bz = score, z
        if bz in (zi.get("topTube"), zi.get("seatTube")):
            split = seat_split(poly.center)
            if split is not None:
                bz = zi["seatTube" if split > 0 else "topTube"]
        idx[poly.index] = bz
    me.polygons.foreach_set("material_index", idx)
    me.update()

def shade(ob):
    me = ob.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

def build(voxel=0.0008, fillet=12, band=14, smooth=0, melt=0):
    TUBES.clear()
    frame = fuse("Frame", frame_parts(), frame_cuts(), voxel, fillet, band, smooth, melt)
    frame_tubes = list(TUBES)
    TUBES.clear()
    fork = fuse("Fork", fork_parts(), fork_cuts(), voxel, fillet, band, smooth, melt)
    fork_tubes = list(TUBES)
    assign_zones(frame, ["headTube", "topTube", "downTube", "seatTube", "seatStays", "chainStays"], frame_tubes)
    assign_zones(fork, ["fork"], fork_tubes)
    TUBES[:] = frame_tubes + fork_tubes      # export_variants.py cuts the zone boundaries with them
    for o in (frame, fork):
        shade(o)
    for n in ("_build", "_cut"):
        bpy.data.collections.remove(bpy.data.collections[n])
    return frame, fork

KEY = dict(STACK=STACK, FORK_A2C=FORK_A2C, BB=BB, rear_hub=rear_hub, front_hub=front_hub, ht_top=ht_top, ht_bot=ht_bot,
           HALF_REAR=HALF_REAR, HALF_FRONT=HALF_FRONT, WHEEL_R=WHEEL_R, TIRE_W=TIRE_W,
           DROP_HALF_REAR=DROP_HALF_REAR, DROP_HALF_FRONT=DROP_HALF_FRONT)
