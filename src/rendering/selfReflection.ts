import * as THREE from 'three';
import type { Divider, ZoneId, ZoneState } from '../state/types';

/**
 * The frame mirrored in its own paint. The frame's tubes are described by a few
 * capsules (GLB extras, see blender/export_variants.py); the paint shader
 * intersects each fragment's mirror ray with them analytically and, on a hit,
 * swaps the studio reflection for the paint colour of the tube it sees. No
 * extra render pass, no noise, works off screen, and it only touches frame paint.
 */

/** Max capsules in the shader's fixed-size arrays (the models have 15). */
const CAPS_MAX = 16;

export const selfReflectionUniforms = {
  uCapCount: { value: 0 },
  uCapA: { value: Array.from({ length: CAPS_MAX }, () => new THREE.Vector4()) }, // start, radius
  uCapB: { value: Array.from({ length: CAPS_MAX }, () => new THREE.Vector4()) }, // end, 1 = chameleon
  uCapColor: { value: Array.from({ length: CAPS_MAX }, () => new THREE.Color()) },
};

let capZone: ZoneId[] = [];

/** `tubes`: 8 numbers per capsule — start xyz, end xyz, radius, index into `zones`. */
export function setReflectionTubes(tubes: number[], zones: ZoneId[]): void {
  const u = selfReflectionUniforms;
  const n = Math.min(CAPS_MAX, tubes.length / 8);
  u.uCapCount.value = n;
  capZone = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay, az, bx, by, bz, r, z] = tubes.slice(i * 8, i * 8 + 8);
    u.uCapA.value[i].set(ax, ay, az, r);
    u.uCapB.value[i].set(bx, by, bz, 0);
    capZone.push(zones[z]);
  }
}

/** Colour of the topmost divider covering bike-space point (x, y), if any. */
function dividerColorAt(dividers: Divider[], x: number, y: number): string | null {
  let color: string | null = null;
  for (const d of dividers) {
    if (d.kind === 'shape') {
      const a = ((d.rotation ?? 0) * Math.PI) / 180;
      const px = x - (d.cx ?? 0);
      const py = y - (d.cy ?? 0);
      const u = Math.cos(a) * px + Math.sin(a) * py;
      const v = -Math.sin(a) * px + Math.cos(a) * py;
      if (Math.abs(u) < (d.w ?? 0.1) / 2 && Math.abs(v) < (d.h ?? 0.1) / 2) color = d.color;
    } else {
      // Below the line (see syncDividerUniforms).
      const s = d.bx >= d.ax ? 1 : -1;
      if (((d.bx - d.ax) * (y - d.ay) - (d.by - d.ay) * (x - d.ax)) * s < 0) color = d.color;
    }
  }
  return color;
}

/** Paint the capsules in the tubes' base (or divider) colours. `floorY` turns
 *  the model's height into the dividers' bike space. */
export function syncReflectionColors(
  zones: Record<ZoneId, ZoneState>,
  dividers: Divider[],
  floorY: number,
): void {
  const { uCapA, uCapB, uCapColor } = selfReflectionUniforms;
  capZone.forEach((zone, i) => {
    const a = uCapA.value[i];
    const b = uCapB.value[i];
    const div = dividerColorAt(dividers, (a.x + b.x) / 2, (a.y + b.y) / 2 + floorY);
    uCapColor.value[i].set(div ?? zones[zone].baseColor);
    b.w = !div && zones[zone].finish === 'chameleon' ? 1 : 0;
  });
}

/** Needs vFlakePos (flakes.ts), chamPaint (ZoneMaterial) and the env map. */
export const SELF_REFLECTION_HEAD = /* glsl */ `
#ifdef USE_ENVMAP // not until the studio HDRI has loaded
#define CAPS_MAX ${CAPS_MAX}
uniform int uCapCount;
uniform vec4 uCapA[CAPS_MAX];
uniform vec4 uCapB[CAPS_MAX];
uniform vec3 uCapColor[CAPS_MAX];
uniform highp mat4 modelViewMatrix;
// Mirror ray o + t·d (model space) against the tubes. rgb: light coming back
// from the one hit; coverage for a sharp (x) and a rough (y) mirror lobe.
vec3 selfReflect(vec3 o, vec3 d, float roughA, float roughB, out vec2 cover) {
  cover = vec2(0.0);
  vec3 col = vec3(0.0);
  vec3 nrm = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < CAPS_MAX; i++) {
    if (i >= uCapCount) break;
    float r = uCapA[i].w;
    vec3 u = uCapB[i].xyz - uCapA[i].xyz;
    vec3 w = o - uCapA[i].xyz;
    float c = dot(u, u);
    // Closest approach of the ray to the tube's axis.
    float b = dot(d, u);
    float e = dot(u, w);
    float s = clamp((e - b * dot(d, w)) / max(c - b * b, 1e-6), 0.0, 1.0);
    float t = b * s - dot(d, w);
    if (t <= 0.0) continue;
    vec3 q = w + d * t - u * s;
    float dist = length(q);
    // A tube doesn't mirror itself; fade in away from its own surface.
    float own = length(w - u * clamp(e / c, 0.0, 1.0));
    float vis = smoothstep(r * 1.35, r * 2.0, own);
    vec2 k = 0.0006 + t * vec2(roughA, roughB);
    vec2 cv = vis * (1.0 - smoothstep(vec2(r) - k, vec2(r) + k, vec2(dist)));
    if (cv.y <= 0.0) continue;
    vec3 n = normalize(q - d * sqrt(max(r * r - dist * dist, 0.0)));
    float wt = cv.y / (t * t);
    vec3 tube = uCapColor[i];
    if (uCapB[i].w > 0.5) tube = chamPaint(tube, max(dot(n, -d), 0.0));
    col += tube * wt;
    nrm += n * wt;
    sum += wt;
    cover = max(cover, cv);
  }
  if (sum <= 0.0) return vec3(0.0);
  // Light that tube like the real one: studio irradiance plus the key light.
  vec3 nv = normalize((modelViewMatrix * vec4(nrm, 0.0)).xyz);
  vec3 light = getIBLIrradiance(nv) * PAINT_IRRADIANCE * RECIPROCAL_PI;
  #if NUM_DIR_LIGHTS > 0
    light += directionalLights[0].color * max(dot(nv, directionalLights[0].direction), 0.0) * RECIPROCAL_PI;
  #endif
  return col / sum * light;
}
#endif
`;
