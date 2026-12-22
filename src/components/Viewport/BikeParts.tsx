import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { partsUrl } from '../../geometry/bikeModel';
import type { BikeVariant } from '../../state/types';

/**
 * The optional one-piece cockpit and carbon saddle (blender/export_parts.py),
 * fitted to the variant's head tube and seat tube. Not paintable; fetched the
 * first time they are shown.
 */
export function BikeParts({ variant }: { variant: BikeVariant }) {
  const { scene } = useGLTF(partsUrl(variant));
  return (
    <>
      {(scene.children as THREE.Mesh[]).map((m) => (
        <mesh
          key={m.uuid}
          geometry={m.geometry}
          material={m.material}
          castShadow
          receiveShadow
        />
      ))}
    </>
  );
}
