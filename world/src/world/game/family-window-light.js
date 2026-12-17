import * as THREE from 'three';

const clamp01=n=>Math.max(0,Math.min(1,n));
export function familyDaylight(hour, weather) {
  const h=((Number(hour??0)%24)+24)%24;
  const sun=clamp01(Math.min((h-6.5)/2.1,(19.1-h)/2.2));
  const rain=clamp01(Number(weather?.rain)||0);
  const clouds=clamp01(Number(weather?.cloudCover??weather?.clouds)||0);
  return sun*(1-rain*.92)*(1-clouds*.65);
}

/**
 * A small local approximation of sunlight suspended in dust. Build all
 * apertures into one depth-tested mesh; never add lights, fog, collisions,
 * or a post-process pass. The panes stay within each matching room.
 */
export function buildFamilyWindowLight(windows) {
  const ends=[], uv=[], strength=[];
  function panel(a,b,c,d,power) {
    ends.push(...a,...b,...c,...a,...c,...d);
    uv.push(0,0,1,0,1,1,0,0,1,1,0,1);
    strength.push(power,power,power,power,power,power);
  }
  for (const {x,y,z,width,height,direction,depth,power} of windows) {
    const innerZ=z+direction*.07, roomZ=innerZ+direction*depth;
    const core=y-.10, edge=width*.39;
    const slant=direction*-.31;
    for(const side of [-1,1]) {
      // Two separated cross-sections make a shaft visible from either room
      // angle without looking like a single solid polygon over the camera.
      panel([x-edge,core+side*height*.26,innerZ],[x+edge,core+side*height*.26,innerZ],
        [x+edge*.72+slant,.16+side*.10,roomZ],[x-edge*.72+slant,.16+side*.10,roomZ],power*.54);
    }
    panel([x-edge*.62+slant,.024,roomZ-direction*.76],[x+edge*.62+slant,.024,roomZ-direction*.76],
      [x+edge+slant,.024,roomZ+direction*.37],[x-edge+slant,.024,roomZ+direction*.37],power*.82);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(ends,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('panePower',new THREE.Float32BufferAttribute(strength,1));
  geometry.computeBoundingSphere();
  const uniforms={daylight:{value:0}};
  const material=new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      attribute float panePower;
      varying vec2 beamUv;
      varying float beamPower;
      void main() {
        beamUv=uv; beamPower=panePower;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform float daylight;
      varying vec2 beamUv;
      varying float beamPower;
      void main() {
        float rim=smoothstep(0.0,.18,beamUv.x)*smoothstep(0.0,.18,1.0-beamUv.x);
        float taper=smoothstep(0.0,.12,beamUv.y)*smoothstep(0.0,.28,1.0-beamUv.y);
        float mullion=.79+.21*smoothstep(.018,.052,abs(beamUv.x-.5));
        float alpha=daylight*beamPower*rim*taper*mullion;
        gl_FragColor=vec4(1.0,.73,.43,alpha);
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='family-window-light-shafts';
  mesh.visible=false;
  const setDaylight=({hour,weather}={})=>{
    uniforms.daylight.value=familyDaylight(hour,weather);
    mesh.visible=uniforms.daylight.value>.005;
  };
  return {mesh,setDaylight};
}
