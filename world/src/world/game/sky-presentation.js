import { BackSide, Color, DataTexture, LinearFilter, Mesh, RedFormat, RepeatWrapping, ShaderMaterial, SphereGeometry } from 'three';

/**
 * A cached dome must still belong to the current scene, not a disposed district.
 *
 * The dome is background, not scenery. It used to depth-test against a camera
 * far plane shorter than its own 150 m radius (Mobile Low: 90 m draw distance
 * + 80 = 147.5 m after one adaptive step), so the whole sphere was clipped and
 * the sky collapsed to one flat colour. A true background additionally projects
 * at clip-space far depth (see buildRegionalSky); draw order alone does not
 * stop the GPU from clipping geometry.
 */
export function resolveSceneSky(scene, cached) {
  let dome = null;
  for (let node = cached; node; node = node.parent) {
    if (node === scene) { dome = cached; break; }
  }
  if (!dome) dome = scene?.getObjectByName?.('sky-dome') || null;
  if (dome?.material) {
    dome.material.depthTest = false;
    dome.material.depthWrite = false;
    dome.renderOrder = -1000;
    dome.frustumCulled = false;
  }
  return dome;
}

/** Keep the authored gradient but make its colours follow the actual blended
 * clock and weather. Overcast hides the celestial disc and stars. */
export function skyPalette({ mode = 'night', sky = '#0b131f', fog = '#101a27',
  sun = '#c3d1f2', cloudCover = 0 } = {}) {
  const cloud = Math.max(0, Math.min(1, Number(cloudCover) || 0));
  const day = mode === 'day', night = mode === 'night';
  const blend = (a,b,t) => '#' + new Color(a).lerp(new Color(b),t).getHexString();
  const skyWeight = 0.25 + cloud * 0.65;
  return {
    zenith: blend(night ? '#04070d' : day ? '#2f6cae' : '#221a30', sky, skyWeight),
    middle: blend(night ? '#0d1725' : day ? '#6ba3d2' : '#4a3446', sky, skyWeight),
    horizon: blend(night ? '#16222f' : day ? '#a9c8e2' : '#7a5250', fog, 0.35 + cloud * 0.55),
    ground: blend(night ? '#070a10' : day ? '#5b6a72' : '#2a1e22', fog, cloud * 0.35),
    disc: sun,
    celestialVisibility: (1 - cloud) ** 2,
  };
}

// A camera-centred background, not scenery: robust to every moving far plane,
// zoom and AO budget. Translation is removed from viewMatrix and projected
// depth is forced to w, so the horizon doesn't move with the garage handoff.
export function cloudClock(seconds) {
  // Texture coordinates wrap seamlessly. Resetting the render clock cannot
  // introduce a cloud that's tied to a street pole or a scene boundary.
  return (Number.isFinite(seconds) ? Math.max(0,seconds) : 0) / 150;
}

function cloudField() {
  const size=64,data=new Uint8Array(size*size);
  const step=(x,y,count)=>{
    const u=x*count/size,v=y*count/size;
    const hash=(i,j)=>((Math.imul((i%count+count)%count+57,1376312589)^
      Math.imul((j%count+count)%count+19,83492791))>>>10)%1024/1023;
    const f=n=>{const t=n-Math.floor(n);return t*t*(3-2*t);};
    const px=Math.floor(u),py=Math.floor(v), tx=f(u),ty=f(v);
    const a=hash(px,py)*(1-tx)+hash(px+1,py)*tx;
    const b=hash(px,py+1)*(1-tx)+hash(px+1,py+1)*tx;
    return a*(1-ty)+b*ty;
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)data[y*size+x]=Math.round(
    255*(.60*step(x,y,4)+.30*step(x,y,9)+.10*step(x,y,19))
  );
  const texture=new DataTexture(data,size,size,RedFormat);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function buildRegionalSky() {
  const uniforms = {
    zenith: { value: new Color() }, middle: { value: new Color() },
    horizon: { value: new Color() }, ground: { value: new Color() },
    clouds: {value:cloudField()}, cloudTime:{value:0}, cloudCover:{value:.26}, cloudLight:{value:.35}, starVisibility:{value:0}, discStrength:{value:1}, moonMode:{value:0},
  };
  const material = new ShaderMaterial({
    uniforms, side: BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: `
      varying vec3 worldDirection;
      void main() {
        worldDirection = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      uniform vec3 zenith, middle, horizon, ground;
      uniform sampler2D clouds;
      uniform float cloudTime,cloudCover,cloudLight,starVisibility,discStrength,moonMode;
      varying vec3 worldDirection;
      void main() {
        vec3 direction = normalize(worldDirection);
        float y = direction.y;
        vec3 sky = mix(horizon, middle, smoothstep(0.015, 0.31, y));
        sky = mix(sky, zenith, smoothstep(0.25, 0.93, y));
        sky = mix(sky, ground, 1.0 - smoothstep(-0.19, -0.03, y));
        vec2 uv=direction.xz * (.54/max(.15,y)) + vec2(cloudTime,cloudTime*.38);
        float shape=texture2D(clouds,uv).r;
        float mask=smoothstep(.68-cloudCover*.31,.87-cloudCover*.21,shape);
        float opacity=mask*smoothstep(.04,.27,y)*(1.0-smoothstep(.63,.99,y))*(.34+cloudCover*.43);
        vec3 cloudColor=mix(middle,vec3(.77,.72,.67),cloudLight);
        sky=mix(sky,cloudColor,opacity);
        vec3 sunDir=normalize(mix(vec3(-.72,.33,.60),vec3(.48,.53,.60),moonMode));
        float discDistance=max(.0,1.0-dot(direction,sunDir));
        float disc=(1.0-smoothstep(.00028,.00055,discDistance))*.72;
        float halo=(1.0-smoothstep(.0004,.015,discDistance))*.20;
        sky+=mix(vec3(.86,.59,.39),vec3(.55,.65,.88),moonMode)*(disc+halo)*discStrength*(1.0-opacity);
        if(starVisibility>.03 && y>.13){
          // Fixed star coordinates, independent of drifting cloud coordinates.
          vec2 angular=vec2(atan(direction.z,direction.x),asin(y))*112.0;
          float seed=fract(sin(dot(floor(angular),vec2(41.47,19.63)))*12315.154);
          float star=step(.991,seed)*(1.0-smoothstep(.08,.26,length(fract(angular)-.5)));
          sky+=vec3(.70,.79,1.0)*star*starVisibility*(1.0-opacity);
        }
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new Mesh(new SphereGeometry(1, 32, 16), material);
  dome.name = 'sky-dome';
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  let paintedKey;
  dome.userData.paint = (options) => {
    const key = [options.mode, options.sky, options.fog, options.cloudCover || 0].join("|");
    if (key === paintedKey) return;
    paintedKey = key;
    const palette = skyPalette(options);
    for (const color of ['zenith','middle','horizon','ground']) uniforms[color].value.set(palette[color]);
    uniforms.cloudCover.value = Math.max(.25,Number(options.cloudCover)||0);
    uniforms.cloudLight.value = options.mode === 'night' ? .12 : options.mode === 'day' ? .78 : .53;
    uniforms.moonMode.value = options.mode === 'night' ? 1 : 0;
    uniforms.starVisibility.value = palette.celestialVisibility*(options.mode==='night'?1:options.mode==='day'?0:.25);
    uniforms.discStrength.value = palette.celestialVisibility;
    if (options.fog) uniforms.horizon.value.lerp(new Color(options.fog), 0.65);
  };
  dome.userData.animate = seconds => { uniforms.cloudTime.value = cloudClock(seconds); };
  material.addEventListener('dispose',()=>uniforms.clouds.value.dispose());
  dome.userData.paint({ mode: 'day', sky: '#97accc', fog: '#a8b6c6' });
  return dome;
}
