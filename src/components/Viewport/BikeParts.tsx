import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { partsUrl } from '../../geometry/bikeModel';
import type { BikeVariant } from '../../state/types';
import { useUIStore, type BikePart } from '../../state/uiStore';
import { measureUVScale, setZoneAspect } from '../../rendering/zoneMetrics';
import { ZonePaintedMaterial } from './ZoneMaterial';

const TAPE = 'cockpit_barTape';

/**
 * The optional add-on parts (saddle, cockpit, drivetrain; blender/export_parts.py),
 * fitted to the variant's frame; fetched the first time they are
 * shown. Only the bar tape is paintable (zone `barTape`).
 */
export function BikeParts({ variant }: { variant: BikeVariant }) {
  const { scene } = useGLTF(partsUrl(variant));
  const shown = useUIStore((s) => s.parts);
  useMemo(() => {
    const tape = scene.getObjectByName(TAPE) as THREE.Mesh | undefined;
    if (!tape) return;
    const { su, sv } = measureUVScale(tape.geometry);
    if (sv > 0) setZoneAspect('barTape', su / sv);
  }, [scene]);
  return (
    <>
      {(scene.children as THREE.Mesh[]).map((m) => (
        <mesh
          key={m.uuid}
          name={m.name === TAPE ? 'zone:barTape' : m.name}
          visible={shown[m.name.split('_')[0] as BikePart]} // <part>_<material>
          geometry={m.geometry}
          material={m.name === TAPE ? undefined : m.material}
          castShadow
          receiveShadow
        >
          {m.name === TAPE && <ZonePaintedMaterial zone="barTape" />}
        </mesh>
      ))}
    </>
  );
}
