import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useDesignStore } from '../../state/designStore';
import { ENV_GAIN_MAX, envGain, finishMapColors, layerFinish } from '../../rendering/finish';
import { useZoneTexture } from '../../rendering/useZoneTexture';
import { applyDividerShaderMapped } from '../../rendering/dividers';
import { injectFlakes } from '../../rendering/flakes';
import { CHAMELEON_HEAD, setOklab } from '../../rendering/chameleon';
import { SELF_REFLECTION_HEAD, selfReflectionUniforms } from '../../rendering/selfReflection';
import { DEFAULT_CHAMELEON_COLORS, isFrameZone, type ZoneId } from '../../state/types';

interface Props {
  zone: ZoneId;
  side?: THREE.Side;
}

type Compile = NonNullable<THREE.Material['onBeforeCompile']>;

const FRAG_HEAD = /* glsl */ `
// Diffuse studio light on the paint, the same for every finish (relative to
// the env map at ENV_GAIN_MAX).
#define PAINT_IRRADIANCE 0.62
uniform sampler2D uFinish0;
uniform sampler2D uFinish1;
uniform sampler2D uFinish2;
uniform vec3 uDivFinish0;
uniform vec3 uDivFinish1;
uniform vec3 uDivFinish2;
${CHAMELEON_HEAD}`;

// After the base colour (and the dividers, which recolour it in map_fragment):
// read this texel's finish, let the dividers' finish take over where they
// painted, then the chameleon flip on what is chameleon paint.
const fragColor = (dividers: boolean) => /* glsl */ `
vec3 pf0 = texture2D(uFinish0, vMapUv).rgb;
vec3 pf1 = texture2D(uFinish1, vMapUv).rgb;
vec3 pf2 = texture2D(uFinish2, vMapUv).rgb;
${
  dividers
    ? `pf0 = mix(pf0, uDivFinish0, divTotal);
pf1 = mix(pf1, uDivFinish1, divTotal);
pf2 = mix(pf2, uDivFinish2, divTotal);`
    : ''
}
// The flip colour under this viewing angle. Up close every pigment flake lies
// at a slightly different tilt, which mottles the hue.
float chamNdV = abs(dot(normalize(vNormal), normalize(vViewPosition)));
float chamNear = 1.0 - smoothstep(0.4, 1.6, max(fwidth(vFlakePos.x), max(fwidth(vFlakePos.y), fwidth(vFlakePos.z))) / 0.00025);
vec3 chamTilt = flakeHash(floor(vFlakePos / 0.00025)) - 0.5;
chamNdV = clamp(chamNdV + chamTilt.x * 0.22 * chamNear, 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, chamPaint(diffuseColor.rgb, chamNdV) * (1.0 + chamTilt.y * 0.35 * chamNear), pf2.r);
`;

// Where the mirror ray meets another tube, that tube replaces the studio in the
// clear coat's and the base coat's reflection (frame only, see selfReflection.ts).
const SELF_REFLECTION = /* glsl */ `
#ifdef USE_ENVMAP
{
  vec3 selfDir = normalize((vec4(reflect(-geometryViewDir, normal), 0.0) * modelViewMatrix).xyz);
  vec2 selfCover;
  vec3 selfCol = selfReflect(vFlakePos, selfDir, material.clearcoatRoughness, material.roughness, selfCover);
  clearcoatRadiance = mix(clearcoatRadiance, selfCol, selfCover.x);
  radiance = mix(radiance, selfCol, selfCover.y);
}
#endif
`;

/**
 * The painted material for a zone: the compositor's colour map, with the
 * finish read per texel from the compositor's finish maps — the part's finish
 * under the layers' own (finishMapColors / layerFinish), and on the frame the
 * dividers' finish where they recolour the base coat. One material covers all
 * finishes, so layers with their own finish, the chameleon flip on the base
 * coat only and the dividers all work together. Shared by the frame zones and
 * the rims.
 */
export function ZonePaintedMaterial({ zone, side }: Props) {
  const finish = useDesignStore((s) => s.zones[zone]?.finish ?? 'matte');
  const chameleonColors = useDesignStore(
    (s) => s.zones[zone]?.chameleonColors ?? DEFAULT_CHAMELEON_COLORS,
  );
  const tex = useZoneTexture(zone);
  // Global colour dividers apply to the frame only, not the wheels or bar tape.
  const dividers = isFrameZone(zone);

  const uniforms = useMemo(
    () => ({
      uFinish0: { value: tex.finish[0] },
      uFinish1: { value: tex.finish[1] },
      uFinish2: { value: tex.finish[2] },
      uDivFinish0: { value: new THREE.Vector3() },
      uDivFinish1: { value: new THREE.Vector3() },
      uDivFinish2: { value: new THREE.Vector3() },
      uChamA: { value: new THREE.Vector3() },
      uChamB: { value: new THREE.Vector3() },
      uChamC: { value: new THREE.Vector3() },
    }),
    [tex],
  );

  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      // Non-zero so three compiles the clear coat and sheen in; the shader sets
      // the actual amounts per texel.
      clearcoat: 1,
      sheen: 1,
      sheenRoughness: 0.6,
      side: side ?? THREE.FrontSide,
    });
    m.userData.divCoverage = tex.coverage;
    // Reflections at full strength here; the per-texel gain scales them.
    m.onBeforeRender = envGain(ENV_GAIN_MAX);
    const compile: Compile = function (this: THREE.Material, shader, renderer) {
      if (dividers) (applyDividerShaderMapped as Compile).call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      if (dividers) Object.assign(shader.uniforms, selfReflectionUniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>' + FRAG_HEAD)
        .replace('#include <color_fragment>', '#include <color_fragment>' + fragColor(dividers))
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nroughnessFactor = pf0.r;\nmetalnessFactor = pf0.g;',
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
material.clearcoat = pf0.b;
material.clearcoatRoughness = min(max(pf1.r, 0.0525) + geometryRoughness, 1.0);
material.sheenColor *= pf1.b;`,
        )
        // The softboxes are in the studio HDRI already: as area lights on top they
        // doubled up into a second, blurrier highlight (and cost the most here).
        .replace('#include <lights_fragment_begin>', '#undef RE_Direct_RectArea\n#include <lights_fragment_begin>')
        .replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
radiance *= pf1.g;
clearcoatRadiance *= pf1.g;
#endif
iblIrradiance *= PAINT_IRRADIANCE;
${dividers ? SELF_REFLECTION : ''}`,
        );
      injectFlakes(shader, 'pf2.g', 'pf2.r');
      // After injectFlakes, which declares vFlakePos.
      if (dividers) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_physical_pars_fragment>',
          '#include <lights_physical_pars_fragment>' + SELF_REFLECTION_HEAD,
        );
      }
    };
    m.onBeforeCompile = compile;
    // three keys its program cache on the source of onBeforeCompile, the same for
    // both: without this the bar tape gets the frame's program, dividers and all.
    m.customProgramCacheKey = () => (dividers ? 'paint-dividers' : 'paint');
    return m;
  }, [tex, side, dividers, uniforms]);

  useEffect(() => () => material.dispose(), [material]);

  // Divider regions take the finish the layers would get on this part.
  useEffect(() => {
    const c = finishMapColors(layerFinish(undefined, finish));
    uniforms.uDivFinish0.value.fromArray(c[0]);
    uniforms.uDivFinish1.value.fromArray(c[1]);
    uniforms.uDivFinish2.value.fromArray(c[2]);
  }, [finish, uniforms]);

  useEffect(() => {
    setOklab(uniforms.uChamA.value, chameleonColors[0]);
    setOklab(uniforms.uChamB.value, chameleonColors[1]);
    setOklab(uniforms.uChamC.value, chameleonColors[2]);
  }, [chameleonColors, uniforms]);

  return <primitive object={material} attach="material" />;
}
