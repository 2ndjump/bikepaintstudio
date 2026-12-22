import * as THREE from 'three';
import type { RimParams } from '../state/types';

/** 700C bead-seat radius (622mm BSD / 2 + hook). The tire seats here. */
export const RIM_OUTER_RADIUS = 0.3115;
export const HUB_LENGTH = 0.1;

/** Half the opening between the rim's hooks, where the tyre's sidewalls run in. */
export const rimBeadHalf = (params: RimParams) => params.width / 2000 - 0.0024;

/** Points per sidewall: spoke bed → bulge, then up to and over the hook. */
const FLANK = 20;

/**
 * Modern carbon rim as one molded shape: a rounded spoke bed that flows into
 * flat flanks, widest just below the tyre, closing in to a rounded hook.
 * Lathe profile in (radius, lateral).
 */
export function buildRimProfileGeometry(
  params: RimParams,
  rimOuter: number = RIM_OUTER_RADIUS,
): THREE.BufferGeometry {
  const depthM = params.depth / 1000;
  const halfW = params.width / 2000; // external half-width
  const maxHalfW = halfW * 1.04; // bulge below the bead

  const rInner = Math.max(0.12, rimOuter - depthM);
  const bulgeR = rimOuter - depthM * 0.30;

  const side: THREE.Vector2[] = [];
  for (let k = 0; k <= FLANK; k++) {
    const s = (k / FLANK) ** 1.8; // denser around the spoke bed
    side.push(new THREE.Vector2(rInner + (bulgeR - rInner) * s, maxHalfW * (1 - (1 - s) ** 1.7) ** 0.6));
  }
  const hook = 0.0012; // hook radius
  for (let k = 1; k <= 4; k++) {
    const s = k / 4;
    side.push(new THREE.Vector2(bulgeR + (rimOuter - hook - bulgeR) * s, maxHalfW + (halfW * 0.98 - maxHalfW) * s * s));
  }
  for (let k = 1; k <= 5; k++) {
    const t = (k / 5) * Math.PI;
    side.push(new THREE.Vector2(rimOuter - hook + hook * Math.sin(t), halfW * 0.98 - hook + hook * Math.cos(t)));
  }
  side.push(new THREE.Vector2(rimOuter - 0.004, halfW * 0.98 - 2 * hook)); // down into the tyre bed
  const points = [...side.map((p) => new THREE.Vector2(p.x, -p.y)), ...side.slice().reverse()];

  const SEGMENTS = 160;
  const geo = new THREE.LatheGeometry(points, SEGMENTS);
  geo.computeVertexNormals();
  // The first and last column coincide but only saw one side each: share their
  // normals, or the lathe seam shows as a line in glossy and chameleon paint.
  const nor = geo.attributes.normal;
  const last = SEGMENTS * points.length;
  const v = new THREE.Vector3();
  for (let j = 0; j < points.length; j++) {
    v.fromBufferAttribute(nor, j).add(new THREE.Vector3().fromBufferAttribute(nor, last + j)).normalize();
    nor.setXYZ(j, v.x, v.y, v.z);
    nor.setXYZ(last + j, v.x, v.y, v.z);
  }
  // Same for the profile's two ends, which meet in the middle of the spoke bed.
  for (let i = 0; i < nor.count; i++) {
    const j = i % points.length;
    if (j !== 0 && j !== points.length - 1) continue;
    v.fromBufferAttribute(nor, i).setY(0).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  remapLatheUVToSidewalls(geo, side);
  return geo;
}

/**
 * Remap the lathe UV so a decal reads the same on both sidewalls AND without
 * morphing: V runs by ARC LENGTH along each sidewall (spoke bed = 0 → bead = 1),
 * U is flipped on the +lateral half. The seam sits in the tyre bed (hidden).
 */
function remapLatheUVToSidewalls(geo: THREE.BufferGeometry, side: THREE.Vector2[]): void {
  const uv = geo.attributes.uv;
  const bead = side.length - 4; // top of the hook: what lies beyond is under the tyre
  const arc = [0];
  for (let j = 1; j < side.length; j++) arc.push(arc[j - 1] + side[j].distanceTo(side[j - 1]));
  const n = side.length * 2;
  for (let i = 0; i < uv.count; i++) {
    const j = i % n;
    const plus = j >= side.length;
    if (plus) uv.setX(i, 1 - uv.getX(i));
    uv.setY(i, Math.min(1, arc[plus ? n - 1 - j : j] / arc[bead]));
  }
}

/** Middle of the hub flanges, from the hub centre (m). */
const HUB_FLANGE = 0.037;

/** Disc-brake era hub: flanges, center barrel, axle ends reaching ±half
 *  (the dropout inner faces). `drive`: middle of the drive-side (+y) flange. */
export function buildHubGeometry(half: number, drive = HUB_FLANGE): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -half),
    new THREE.Vector2(0.0065, -half),
    new THREE.Vector2(0.0065, -0.046),
    new THREE.Vector2(0.0155, -0.042),
    new THREE.Vector2(0.0235, -0.040),
    new THREE.Vector2(0.0235, -0.0335),
    new THREE.Vector2(0.0150, -0.031),
    new THREE.Vector2(0.0125, -0.015),
    new THREE.Vector2(0.0125, Math.min(0.015, drive - 0.022)),
    new THREE.Vector2(0.0150, drive - 0.006),
    new THREE.Vector2(0.0235, drive - 0.0035),
    new THREE.Vector2(0.0235, drive + 0.003),
    new THREE.Vector2(0.0155, drive + 0.005),
    new THREE.Vector2(0.0065, drive + 0.009),
    new THREE.Vector2(0.0065, half),
    new THREE.Vector2(0.0, half),
  ];
  const geo = new THREE.LatheGeometry(profile, 36);
  geo.computeVertexNormals();
  return geo;
}

/** Tubeless valve standing on the spoke bed (y = 0) along +y: nut, stem, core. */
export function buildValveGeometry(): THREE.BufferGeometry {
  const p = (r: number, y: number) => new THREE.Vector2(r, y);
  return new THREE.LatheGeometry([
    p(0.0046, -0.002), p(0.0046, 0.0022), p(0.0042, 0.0028), p(0.0027, 0.0028), p(0.0027, 0.022),
    p(0.0024, 0.0226), p(0.0016, 0.0226), p(0.0016, 0.027), p(0.0021, 0.0274), p(0.0021, 0.0302), p(0, 0.0306),
  ], 16);
}

/** Bladed aero spokes, alternating hub flange sides. */
export function buildSpokeGeometry(
  params: RimParams,
  drive = HUB_FLANGE,
  rimOuter: number = RIM_OUTER_RADIUS,
): THREE.BufferGeometry[] {
  const depthM = params.depth / 1000;
  const rInner = Math.max(0.12, rimOuter - depthM);

  const geos: THREE.BufferGeometry[] = [];
  const count = params.spokeCount;
  const flangeR = 0.020;

  const SPOKE_WIDTH = 0.0021;
  const SPOKE_THICK = 0.0010;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const rimPoint = new THREE.Vector3(cos * rInner, 0, sin * rInner);
    const hubPoint = new THREE.Vector3(cos * flangeR, side > 0 ? drive - 0.001 : 0.001 - HUB_FLANGE, sin * flangeR);

    const dir = new THREE.Vector3().subVectors(rimPoint, hubPoint);
    const length = dir.length();
    const geo = new THREE.BoxGeometry(SPOKE_WIDTH, length, SPOKE_THICK);

    const mid = new THREE.Vector3().addVectors(rimPoint, hubPoint).multiplyScalar(0.5);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    m.compose(mid, q, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    geos.push(geo);

    // Nipple: a slim collar where the spoke enters the rim.
    const nipple = new THREE.CylinderGeometry(0.0016, 0.0021, 0.009, 10);
    nipple.applyMatrix4(m.compose(rimPoint.clone().addScaledVector(dir.normalize(), -0.003), q, new THREE.Vector3(1, 1, 1)));
    geos.push(nipple);
  }

  return geos;
}
