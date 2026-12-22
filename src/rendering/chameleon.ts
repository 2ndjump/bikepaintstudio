import * as THREE from 'three';

/**
 * Chameleon (interference) pigment: the colour depends on how long the light's
 * path through the flake is, i.e. on the refracted viewing angle. The three
 * flip colours sit at face-on, mid and grazing path length and are blended in
 * OKLab, so the in-between hues stay clean instead of going through grey.
 */

const _c = new THREE.Color();

/** Colour as OKLab, the form the shader's flip colours are uploaded in. */
export function setOklab(out: THREE.Vector3, color: string): void {
  const { r, g, b } = _c.set(color); // linear RGB (ColorManagement on)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out.set(
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  );
}

export const CHAMELEON_HEAD = /* glsl */ `
uniform vec3 uChamA;
uniform vec3 uChamB;
uniform vec3 uChamC;
// Flip colour seen at cos(view angle) = ndv.
vec3 chamRamp(float ndv) {
  // cos of the refracted angle runs 1 → 0.745 (n = 1.5): the path-length change.
  float x = clamp((1.0 - sqrt(1.0 - (1.0 - ndv * ndv) / 2.25)) / 0.255, 0.0, 1.0);
  vec3 lab = mix(mix(uChamA, uChamB, smoothstep(0.0, 0.55, x)), uChamC, smoothstep(0.45, 1.0, x));
  vec3 lms = vec3(
    lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
    lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
    lab.x - 0.0894841775 * lab.y - 1.291485548 * lab.z);
  lms *= lms * lms;
  return max(vec3(
    4.0767416621 * lms.x - 3.3077115913 * lms.y + 0.2309699292 * lms.z,
    -1.2684380046 * lms.x + 2.6097574011 * lms.y - 0.3413193965 * lms.z,
    -0.0041960863 * lms.x - 0.7034186147 * lms.y + 1.707614701 * lms.z), 0.0);
}
// The base coat under the pigment sets how light the paint is.
vec3 chamPaint(vec3 base, float ndv) {
  return base * chamRamp(ndv) * 3.2;
}
`;
