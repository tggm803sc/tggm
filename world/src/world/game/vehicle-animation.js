export function rotateWheels(mesh, speed) {
  mesh.traverse((c) => {
    if (c.name === 'wheel') c.rotation.x += speed;
  });
}

export function steerWheel(mesh, angle) {
  mesh.traverse((c) => {
    if (c.name === 'steering') c.rotation.z = angle;
  });
}

export function toggleLights(mesh, on) {
  mesh.traverse((c) => {
    if (c.material?.emissive) c.material.emissiveIntensity = on ? 1.2 : 0;
  });
}
