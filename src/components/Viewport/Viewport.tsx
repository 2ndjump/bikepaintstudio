import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { BikeFrame } from './BikeFrame';
import { BikeParts } from './BikeParts';
import { BACKDROP_COLOR, FLOOR_Y, FloorShadow, StudioEnvironment } from './StudioEnvironment';
import { DividerHandles } from './DividerHandles';
import { EditControls } from './EditControls';
import { IntroFlight } from './IntroFlight';
import { LayerGizmo } from './LayerGizmo';
import { ZoneHighlight } from './ZoneHighlight';
import { Turntable } from './Turntable';
import { Wheel } from './Wheel';
import { WheelStage } from './WheelStage';
import { START_POSITION, START_TARGET } from './startView';
import { useUIStore } from '../../state/uiStore';
import { isRimZone } from '../../state/types';
import { useBikeModel } from '../../geometry/bikeModel';
import { Suspense, useDeferredValue, useEffect } from 'react';
import { useDesignStore } from '../../state/designStore';
import { syncDividerUniforms, syncDividerPatterns } from '../../rendering/dividers';
import { syncReflectionColors } from '../../rendering/selfReflection';

function DebugExpose() {
  const state = useThree();
  useEffect(() => {
    (window as unknown as { __r3f: unknown }).__r3f = state;
  }, [state]);
  return null;
}

/** Width the bike needs (incl. turntable swing), as a multiple of the canvas
 *  height at camera zoom 1 — below that, the view zooms out to fit. */
const FIT_ASPECT = 1.2;
/** Share of the free height the subject may fill (wide windows): leaves room
 *  for the floor shadow below the wheels. */
const FIT_HEIGHT = 0.85;
/** The same for the wheel designer's single wheel (close up: it nearly fills
 *  the height). */
const FIT_ASPECT_WHEEL = 1.0;
const FIT_HEIGHT_WHEEL = 0.88;

/**
 * Keep the subject centred and fully visible in the free area between the
 * floating panels (elements marked `data-overlay="left|right|top|bottom"`): the
 * projection's centre is shifted onto that area (setViewOffset) and the view
 * zooms out when the area is narrower than FIT_ASPECT × its height.
 */
function ViewFit() {
  const size = useThree((s) => s.size);
  const wheel = useDesignStore((s) => isRimZone(s.activeZone));
  const aspect = wheel ? FIT_ASPECT_WHEEL : FIT_ASPECT;
  const fitHeight = wheel ? FIT_HEIGHT_WHEEL : FIT_HEIGHT;
  const get = useThree((s) => s.get);

  useEffect(() => {
    const update = () => {
      const { camera, gl } = get() as { camera: THREE.PerspectiveCamera; gl: THREE.WebGLRenderer };
      const c = gl.domElement.getBoundingClientRect();
      const W = size.width;
      const H = size.height;
      let left = 0;
      let right = W;
      let top = 0;
      let bottom = H;
      document.querySelectorAll<HTMLElement>('[data-overlay]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0) return; // hidden (e.g. the right panel below lg)
        const side = el.dataset.overlay;
        if (side === 'left') left = Math.max(left, r.right - c.left);
        else if (side === 'right') right = Math.min(right, r.left - c.left);
        else if (side === 'top') top = Math.max(top, r.bottom - c.top);
        else if (side === 'bottom') bottom = Math.min(bottom, r.top - c.top);
      });
      const fw = Math.max(1, right - left);
      const fh = Math.max(1, bottom - top);
      camera.setViewOffset(W, H, W / 2 - (left + right) / 2, H / 2 - (top + bottom) / 2, W, H);
      camera.zoom = Math.min(1, fw / (aspect * H), (fitHeight * fh) / H);
      camera.updateProjectionMatrix();
    };
    update();
    const ro = new ResizeObserver(update);
    document.querySelectorAll('[data-overlay]').forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [size, get, aspect, fitHeight]);

  return null;
}

/** Push the global colour dividers into the shared shader uniforms. */
function DividerSync() {
  const dividers = useDesignStore((s) => s.dividers);
  useEffect(() => {
    syncDividerUniforms(dividers);
    syncDividerPatterns(dividers);
  }, [dividers]);
  return null;
}

/**
 * Post-processing on an 8× multisampled buffer (clean spokes): N8AO ambient
 * occlusion (tube junctions, tyres on the floor, between the spokes), a faint
 * bloom on specular highlights only, and AgX tone mapping like Blender.
 */
function PostEffects() {
  return (
    <EffectComposer multisampling={8}>
      <N8AO aoRadius={0.12} distanceFalloff={1} intensity={1.5} quality="low" halfRes />
      <Bloom luminanceThreshold={1.2} luminanceSmoothing={0.2} intensity={0.25} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}

/**
 * The selected variant's bike on the turntable: Blender frameset + procedural
 * wheels at its hubs, standing on the studio floor. Suspends while the GLB loads.
 */
/** Suspense fallback of the first model load: raises the loading flag while mounted. */
function ModelLoading() {
  useEffect(() => {
    useUIStore.getState().setModelLoading(true);
    return () => useUIStore.getState().setModelLoading(false);
  }, []);
  return null;
}

function Bike() {
  // Deferred: while another variant's GLB (~4.7 MB, fetched only when picked)
  // loads, the current bike stays up (no Suspense fallback, the turntable
  // keeps its angle) and swaps when ready.
  const wanted = useDesignStore((s) => s.variant);
  const variant = useDeferredValue(wanted);
  useEffect(() => {
    useUIStore.getState().setModelLoading(wanted !== variant);
  }, [wanted, variant]);
  const activeZone = useDesignStore((s) => s.activeZone);
  const model = useBikeModel(variant);
  const parts = useUIStore((s) => s.parts);
  // Wheel designer: the bike is hidden (keeping its turntable angle) and the
  // selected wheel is shown alone.
  const wheelMode = isRimZone(activeZone);
  const { frontHub, rearHub } = model;
  const zones = useDesignStore((s) => s.zones);
  const dividers = useDesignStore((s) => s.dividers);
  useEffect(() => syncReflectionColors(zones, dividers, FLOOR_Y), [model, zones, dividers]);

  return (
    <>
      <group visible={!wheelMode}>
        <Turntable axisX={(frontHub.x + rearHub.x) / 2} enabled={!wheelMode}>
          <DividerHandles />
          <group position={[0, FLOOR_Y, 0]}>
            <FloorShadow
              x={(frontHub.x + rearHub.x) / 2}
              length={frontHub.x - rearHub.x + 2 * model.wheelRadius + 0.25}
              width={0.42}
            />
            <BikeFrame model={model} />
            {Object.values(parts).includes(true) && (
              // Own boundary: the bike stays up while the parts load.
              <Suspense fallback={null}>
                <BikeParts variant={variant} />
              </Suspense>
            )}
            <ZoneHighlight model={model} />
            <Wheel
              position={[frontHub.x, frontHub.y, frontHub.z]}
              zone="frontRim"
              tireWidth={model.tireWidth / 2}
              wheelRadius={model.wheelRadius}
              hubHalf={model.hubHalfFront}
            />
            <Wheel
              position={[rearHub.x, rearHub.y, rearHub.z]}
              zone="rearRim"
              tireWidth={model.tireWidth / 2}
              wheelRadius={model.wheelRadius}
              hubHalf={model.hubHalfRear}
              cassette={parts.drivetrain}
            />
          </group>
        </Turntable>
      </group>
      {wheelMode && <WheelStage zone={activeZone} model={model} />}
    </>
  );
}

export function Viewport() {
  const wheelMode = useDesignStore((s) => isRimZone(s.activeZone));
  const intro = useUIStore((s) => s.intro);

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        // Behind the start page's video the studio only draws when something changes.
        frameloop={intro === 'start' ? 'demand' : 'always'}
        camera={{ position: START_POSITION.toArray(), fov: 33 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          // Khronos PBR Neutral instead of ACES: in the bright white studio ACES
          // washed saturated paint out (red → pink) and greyed the white backdrop;
          // Neutral keeps the picked colours true and only rolls off highlights.
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1.0,
        }}
        dpr={[1, 2]}
      >
        <color attach="background" args={[BACKDROP_COLOR]} />

        {/* Fixed studio: cyclorama, softbox lights, reflection environment. */}
        <StudioEnvironment />

        <DebugExpose />
        <ViewFit />
        <DividerSync />
        <EditControls />
        <Suspense fallback={<ModelLoading />}>
          <Bike />
          <IntroFlight />
        </Suspense>
        <PostEffects />

        {/* The studio stays put: the camera only zooms, pans and tilts within
            limits (azimuth locked straight at the back wall); horizontal
            rotate-drag spins the bike instead (Turntable). */}
        <OrbitControls
          makeDefault
          enabled={intro === 'studio'}
          // The wheel designer turns the wheel on drag instead; only zoom stays.
          enablePan={!wheelMode}
          enableRotate={!wheelMode}
          minDistance={0.5}
          maxDistance={6}
          minAzimuthAngle={0}
          maxAzimuthAngle={0}
          minPolarAngle={0.9}
          maxPolarAngle={1.62}
          target={START_TARGET}
          // Swap drag/turn: left mouse pans (drag), right mouse rotates (turn).
          mouseButtons={{
            LEFT: THREE.MOUSE.PAN,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE,
          }}
        />
      </Canvas>
      <LayerGizmo />
    </div>
  );
}
