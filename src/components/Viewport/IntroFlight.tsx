import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUIStore } from '../../state/uiStore';
import { START_POSITION, START_TARGET, START_YAW, TURNTABLE } from './startView';

const SECONDS = 3.4;
/** Where the flight starts: close to the head tube, from the bike's other end. */
const FROM = { yaw: 0.75, target: new THREE.Vector3(0.3, 0.36, 0), offset: new THREE.Spherical(1.05, 1.15, 0) };
const TO = { yaw: START_YAW, target: START_TARGET, offset: new THREE.Spherical().setFromVector3(START_POSITION.clone().sub(START_TARGET)) };

const _target = new THREE.Vector3();
const _offset = new THREE.Spherical();

/**
 * The camera flight from the start page into the studio's start view. Sits in
 * the bike's Suspense boundary, so it only takes off once the bike is there.
 */
export function IntroFlight() {
  const intro = useUIStore((s) => s.intro);
  const time = useRef(0);
  useFrame(({ camera, scene }, delta) => {
    if (intro !== 'starting' && intro !== 'flight') return;
    const { setIntro } = useUIStore.getState();
    if (intro === 'starting') setIntro('flight');
    // Capped: the first frames compile shaders and would skip part of the way.
    time.current += Math.min(delta, 1 / 20);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const u = still ? 1 : Math.min(1, time.current / SECONDS);
    const k = THREE.MathUtils.smootherstep(u, 0, 1);
    const { lerp } = THREE.MathUtils;
    _target.lerpVectors(FROM.target, TO.target, k);
    _offset.set(lerp(FROM.offset.radius, TO.offset.radius, k), lerp(FROM.offset.phi, TO.offset.phi, k), 0);
    camera.position.setFromSpherical(_offset).add(_target);
    camera.lookAt(_target);
    scene.getObjectByName(TURNTABLE)!.rotation.y = lerp(FROM.yaw, TO.yaw, k);
    if (u === 1) setIntro('studio');
  });
  return null;
}
