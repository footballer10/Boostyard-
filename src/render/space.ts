import * as THREE from 'three';
// Game units (1 = 1 cm, x/y flat, z up, blue attacks +y) to drawing units (1 = 1 m, y up, blue attacks -z).
// The game's axes are left-handed, so directions must be converted with these helpers, never copied.
export const S = 0.01;
export const toV = (x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(-x * S, z * S, -y * S);
export const dirV = (x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(-x, z, -y);
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
// Orientation for a model that is built with its nose towards -Z, its right side towards +X and its roof towards +Y.
export function toQ(qx: number, qy: number, qz: number, qw: number, out = new THREE.Quaternion()): THREE.Quaternion {
  const fx = 1 - 2 * (qy * qy + qz * qz), fy = 2 * (qx * qy + qz * qw), fz = 2 * (qx * qz - qy * qw);
  const rx = 2 * (qx * qy - qz * qw), ry = 1 - 2 * (qx * qx + qz * qz), rz = 2 * (qy * qz + qx * qw);
  dirV(rx, ry, rz, X); dirV(-fx, -fy, -fz, Z); Y.crossVectors(Z, X);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
