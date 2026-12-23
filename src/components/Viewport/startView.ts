import * as THREE from 'three';

/** The studio's opening view: straight at the back wall; the bike's start angle
 *  (Turntable) gives the 3/4 view. */
export const START_POSITION = new THREE.Vector3(0.09, 0.75, 2.48);
export const START_TARGET = new THREE.Vector3(0.09, 0.32, 0);
/** Start angle of the turntable: the 3/4 view the orbit camera used to open with. */
export const START_YAW = -0.7;
/** Object name of the turntable's turning group. */
export const TURNTABLE = 'turntable';
