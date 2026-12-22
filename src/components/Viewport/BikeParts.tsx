import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { partsUrl } from '../../geometry/bikeModel';
import type { BikeVariant } from '../../state/types';
import { useUIStore, type BikePart } from '../../state/uiStore';

/**
 * The optional add-on parts (saddle, cockpit, drivetrain; blender/export_parts.py),
 * fitted to the variant's frame. Not paintable; fetched the
 * first time they are shown.
 */
export function BikeParts({ variant }: { variant: BikeVariant }) {
  const { scene } = useGLTF(partsUrl(variant));
  const shown = useUIStore((s) => s.parts);
  return (
    <>
      {(scene.children as THREE.Mesh[]).map((m) => (
        <mesh
          key={m.uuid}
          visible={shown[m.name.split('_')[0] as BikePart]} // <part>_<material>
          geometry={m.geometry}
          material={m.material}
          castShadow
          receiveShadow
        />
      ))}
    </>
  );
}
