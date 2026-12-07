import * as THREE from 'three';

export const paintMaterial = (color = 0x336699) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.6, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.1 });
export const glassMaterial = () => new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.35, metalness: 0.1, roughness: 0.05 });
export const rubberMaterial = () => new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.0, roughness: 0.9 });
export const chromeMaterial = () => new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1.0, roughness: 0.1 });
export const leatherMaterial = () => new THREE.MeshStandardMaterial({ color: 0x3a2a1a, metalness: 0.0, roughness: 0.7 });
export const plasticMaterial = () => new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.0, roughness: 0.6 });
export const emissiveLight = (color = 0xffffaa) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 });
