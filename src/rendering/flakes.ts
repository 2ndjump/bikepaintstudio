/**
 * Metal-flake glitter for the metallic and chameleon paints, injected into a
 * MeshPhysicalMaterial: the surface is cut into small cells (in the mesh's own
 * space, so the flakes stick to the paint), each holding one round flake with
 * a random tilt. A flake flashes when its tilted normal mirrors one of the
 * studio softboxes into the camera, so the glitter runs over the tubes as the
 * bike turns. The flash is added as emissive light under the (smooth) clear
 * coat. The cell size follows the zoom so a flake always covers a pixel or two.
 */

interface CompileShader {
  vertexShader: string;
  fragmentShader: string;
}

const FRAG_HEAD = /* glsl */ `
varying vec3 vFlakePos;
vec3 flakeHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// x: flash strength of the flake under p, y: a random 0..1 per flake, z: how
// squarely the flake faces the viewer.
vec3 flakeFlash(vec3 p, vec3 n, vec3 v, float power) {
  vec3 cell = floor(p);
  vec3 h = flakeHash(cell);
  vec3 h2 = flakeHash(cell + 17.0);
  vec3 fn = normalize(n + (h * 2.0 - 1.0) * 0.85);
  // The softboxes as seen from the camera (it always faces the back wall):
  // key front-left above, overhead strip, fill from the right.
  float s = pow(max(dot(fn, normalize(v + vec3(-0.45, 0.55, 0.70))), 0.0), power);
  s += 0.7 * pow(max(dot(fn, normalize(v + vec3(0.0, 0.97, 0.24))), 0.0), power);
  s += 0.5 * pow(max(dot(fn, normalize(v + vec3(0.75, 0.30, 0.59))), 0.0), power);
  float disc = smoothstep(0.5, 0.25, length(fract(p) - 0.5));
  return vec3(s * disc * step(0.3, h2.x), h2.y, max(dot(fn, v), 0.0));
}
`;

/**
 * `color` is a GLSL expression for a flake's colour from its random `r` and
 * its facing ratio `ndv`.
 * A lower `power` lets flakes flash further away from the mirror angle, so
 * more of them are lit at once.
 */
function fragBody(color: string, gain: number, power: number, size: number, px: number, weight: string): string {
  const pw = power.toFixed(1);
  return /* glsl */ `
if (${weight} > 0.004) {
  vec3 flakeP = vFlakePos / ${size.toFixed(5)};
  float flakeW = flakeDw / ${size.toFixed(5)};
  // Double the cell size until a cell covers the set pixel count; blend two levels.
  float flakeLod = max(log2(flakeW * ${px.toFixed(2)}), 0.0);
  float flakeL0 = floor(flakeLod);
  vec3 flakeV = normalize(vViewPosition);
  // Two interleaved sets of flakes per level (the second shifted half a cell).
  vec3 flakeA = flakeFlash(flakeP / exp2(flakeL0), normal, flakeV, ${pw});
  vec3 flakeA2 = flakeFlash(flakeP / exp2(flakeL0) + 0.5, normal, flakeV, ${pw});
  vec3 flakeB = flakeFlash(flakeP / exp2(flakeL0 + 1.0), normal, flakeV, ${pw});
  vec3 flakeB2 = flakeFlash(flakeP / exp2(flakeL0 + 1.0) + 0.5, normal, flakeV, ${pw});
  float r = flakeA.y;
  float ndv = flakeA.z;
  vec3 flakeCa = (${color}) * flakeA.x;
  r = flakeA2.y;
  ndv = flakeA2.z;
  flakeCa += (${color}) * flakeA2.x;
  r = flakeB.y;
  ndv = flakeB.z;
  vec3 flakeCb = (${color}) * flakeB.x;
  r = flakeB2.y;
  ndv = flakeB2.z;
  flakeCb += (${color}) * flakeB2.x;
  // From further away a cell stands for many flakes: they average out.
  float flakeFar = exp2(-0.6 * flakeLod);
  totalEmissiveRadiance += mix(flakeCa, flakeCb, flakeLod - flakeL0) * flakeFar * ${gain.toFixed(1)} * ${weight};
}
`;
}

// Screen-space size of the flake grid, taken outside the per-kind branches
// (derivatives are undefined under non-uniform control flow).
const FLAKE_DW = /* glsl */ `
float flakeDw = max(fwidth(vFlakePos.x), max(fwidth(vFlakePos.y), fwidth(vFlakePos.z)));
`;

/**
 * Both flake kinds, each scaled by a GLSL weight expression (0…1 per fragment:
 * where the paint is metallic resp. chameleon). The chameleon flakes take
 * the flip colour of their own tilt (chamRamp, declared by the caller's shader). Per kind:
 * colour, gain, power, smallest cell (metres, seen up close) and about how
 * many pixels a cell covers when zoomed out.
 */
export function injectFlakes(shader: CompileShader, metallic: string, chameleon: string): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFlakePos;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlakePos = position;');
  // Metallic: silver flakes tinted by the paint under them.
  const metal = fragBody('mix(diffuseColor.rgb, vec3(1.0), 0.25 + 0.35 * r)', 2.6, 90, 0.00016, 1.0, metallic);
  // Chameleon: a fine, dense glitter; tilted flakes flash in a shifted hue.
  const cham = fragBody('mix(chamRamp(ndv), vec3(1.0), 0.08 * r)', 5.0, 70, 0.0001, 0.75, chameleon);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + FRAG_HEAD)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + FLAKE_DW + metal + cham);
}
