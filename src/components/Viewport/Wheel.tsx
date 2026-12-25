import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useDesignStore } from '../../state/designStore';
import {
  buildHubGeometry,
  buildRimProfileGeometry,
  buildSpokeGeometry,
  buildValveGeometry,
  RIM_OUTER_RADIUS,
} from '../../geometry/rim';
import { buildTireGeometry } from '../../geometry/tire';
import type { ZoneId } from '../../state/types';
import { ZonePaintedMaterial } from './ZoneMaterial';
import { drawTireLabel, getTireMaps, tireShader } from '../../rendering/tire';
import { brushedMetal } from '../../rendering/brushed';

interface WheelProps {
  position: [number, number, number];
  zone: Extract<ZoneId, 'frontRim' | 'rearRim'>;
  /** Tire cross-section radius (~half tire width). Default: 0.014 (~28mm) */
  tireWidth?: number;
  /** Outer wheel radius where tire meets road. Default: 0.339 */
  wheelRadius?: number;
  /** Hub half-length up to the dropout inner faces. */
  hubHalf: number;
  /** Room for a cassette: the drive-side hub flange moves inwards. */
  cassette?: boolean;
}

export function Wheel({ position, zone, tireWidth = 0.014, wheelRadius = 0.339, hubHalf, cassette = false }: WheelProps) {
  const { depth, width, spokeCount, sidewall, tireLabel } = useDesignStore((s) => s.rim);
  // Geometry only: recolouring the tyres must not rebuild the wheel.
  const rim = useMemo(() => ({ depth, width, spokeCount }), [depth, width, spokeCount]);
  const driveFlange = cassette ? 0.0155 : undefined;

  const rimGeo = useMemo(() => buildRimProfileGeometry(rim), [rim]);
  // The gravel bikes roll on wide knobbly tyres, the road bikes on narrow slicks.
  const kind = tireWidth > 0.017 ? 'gravel' : 'road';
  const tireGeo = useMemo(
    () => buildTireGeometry(tireWidth, wheelRadius, rim, kind === 'gravel'),
    [tireWidth, wheelRadius, rim, kind],
  );
  const hubGeo = useMemo(() => buildHubGeometry(hubHalf, driveFlange), [hubHalf, driveFlange]);

  const valveGeo = useMemo(() => buildValveGeometry(), []);

  const mergedSpokes = useMemo(() => {
    const spokeGeos = buildSpokeGeometry(rim, driveFlange);
    const g = new THREE.BufferGeometry();
    let vertexCount = 0;
    for (const sg of spokeGeos) vertexCount += sg.attributes.position.count;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    let offset = 0;
    for (const sg of spokeGeos) {
      positions.set(sg.attributes.position.array as Float32Array, offset * 3);
      normals.set(sg.attributes.normal.array as Float32Array, offset * 3);
      offset += sg.attributes.position.count;
    }
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    const indices: number[] = [];
    let base = 0;
    for (const sg of spokeGeos) {
      const idx = sg.index;
      if (idx) for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + base);
      base += sg.attributes.position.count;
    }
    if (indices.length > 0) g.setIndex(indices);
    for (const sg of spokeGeos) sg.dispose();
    return g;
  }, [rim, driveFlange]);

  const tireMaps = getTireMaps(kind, wheelRadius);
  useEffect(() => {
    let stale = false;
    drawTireLabel(kind, wheelRadius, tireLabel, () => stale);
    return () => {
      stale = true;
    };
  }, [kind, wheelRadius, tireLabel]);
  // Black anodised hub shell, turned: brushed about its own axle (lathe y).
  const hubMat = useMemo(
    () =>
      brushedMetal(
        { color: '#1b1b1b', roughness: 0.32, metalness: 0.85, anisotropy: 0.5 },
        [new THREE.Vector3()],
        new THREE.Vector3(0, 1, 0),
      ),
    [],
  );

  useEffect(() => () => hubMat.dispose(), [hubMat]);
  useEffect(() => () => rimGeo.dispose(), [rimGeo]);
  useEffect(() => () => tireGeo.dispose(), [tireGeo]);
  useEffect(() => () => hubGeo.dispose(), [hubGeo]);
  useEffect(() => () => valveGeo.dispose(), [valveGeo]);
  useEffect(() => () => mergedSpokes.dispose(), [mergedSpokes]);

  // Valve stem: at the rim bed pointing toward the hub. Instantly reads
  // "real wheel" for one cylinder's worth of geometry.
  const rimInner = Math.max(0.12, RIM_OUTER_RADIUS - rim.depth / 1000);

  return (
    <group name={`wheel:${zone}`} position={position} rotation={[Math.PI / 2, 0, 0]}>
      {/* name `zone:<id>` so the edit tool can raycast + drag decals here too. */}
      <mesh name={`zone:${zone}`} geometry={rimGeo} castShadow receiveShadow>
        <ZonePaintedMaterial zone={zone} side={THREE.DoubleSide} />
      </mesh>

      <mesh geometry={tireGeo} castShadow receiveShadow>
        {/* Matte rubber: dark grey tread, sidewalls in the chosen colour. */}
        <meshStandardMaterial
          key={kind}
          vertexColors
          color={sidewall}
          onBeforeCompile={tireShader[kind]}
          roughness={1}
          roughnessMap={tireMaps.roughnessMap}
          normalMap={tireMaps.normalMap}
          metalness={0}
        />
      </mesh>

      <mesh geometry={hubGeo} material={hubMat} castShadow receiveShadow />

      <mesh geometry={mergedSpokes} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2a2a" roughness={0.45} metalness={0.85} />
      </mesh>

      {/* Valve stem, half a spoke pitch on from spoke 0: between two spokes. */}
      <group rotation={[0, Math.PI / rim.spokeCount, 0]}>
        <mesh geometry={valveGeo} position={[rimInner, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <meshStandardMaterial color="#9a9a9a" roughness={0.35} metalness={0.9} />
        </mesh>
      </group>
    </group>
  );
}
