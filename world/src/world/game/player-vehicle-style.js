import * as THREE from 'three';
import { RIM_FINISHES, NEON_FINISHES } from '../garage.js';

export function applyPlayerVehicleStyle(mesh, style, dimensions, desktop) {
  const data = mesh?.userData;
  if (!data) return;
  const material = data.rimMaterial;
  if (material?.color) {
    const factory = data.factoryRimColor ||= material.color.clone();
    const tint = RIM_FINISHES.find(item => item.id === style?.rim)?.hex;
    if (tint) material.color.set(tint);
    else material.color.copy(factory);
  }
  const neon = desktop ? NEON_FINISHES.find(item => item.id === style?.neon)?.hex : null;
  let glow = data.streetNeon;
  if (!neon) {
    if (!glow) return;
    mesh.remove(glow);
    glow.geometry.dispose();
    glow.material.dispose();
    delete data.streetNeon;
    return;
  }
  if (!glow) {
    glow = new THREE.Mesh(new THREE.PlaneGeometry(dimensions.width * 1.18, dimensions.length * .84),
      new THREE.ShaderMaterial({
        uniforms: { tint: { value: new THREE.Color() } },
        vertexShader: 'varying vec2 p; void main(){p=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: `
          uniform vec3 tint;
          varying vec2 p;
          void main(){
            float falloff = max(0.,1.-dot(p,p)) * (1.-smoothstep(.55,1.,abs(p.x)));
            gl_FragColor=vec4(tint, falloff*falloff*.45);
            #include <colorspace_fragment>
          }`,
        transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
      }));
    glow.name = 'street-neon-underglow';
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = (data.lighting?.decal.position.y ?? .025) + .009;
    glow.userData.vehicleGroundEffect = true;
    mesh.add(glow);
    data.streetNeon = glow;
  }
  glow.material.uniforms.tint.value.set(neon);
}
