/**
 * Close-range materials for the Chester opening. All detail is original and
 * analytic in bind space, so it stays on moving fabric rather than swimming
 * in screen/world space. The licensed albedo/normal atlases are retained.
 */
export const OPENING_DETAIL = Object.freeze({ skin: 1, hair: 2, fabric: 3, bespoke: 4, eye: 5 });

const fragment = /* glsl */ `
  uniform float tggOpeningDetail;
  varying vec3 tggOpeningBind;
  vec3 tggOpeningWeights() {
    vec3 p = tggOpeningBind;
    if (tggOpeningDetail < 1.5) return vec3(1., 0., 0.);
    if (tggOpeningDetail < 2.5) return vec3(0., 1., 0.);
    if (tggOpeningDetail < 3.5) return vec3(0., 0., 1.);
    if (tggOpeningDetail > 4.5) return vec3(0.);
    // The original Jordan atlas paints eyes/brows, lips and hair. Face and
    // Crown masks don't recolour those texels or turn crew colours into skin.
    float head = smoothstep(1.51,1.63,p.y);
    float crown = smoothstep(1.696,1.765,p.y);
    float exposed = smoothstep(0.025,0.15,p.z);
    float skin = head * (1.-crown) * mix(0.32,1.,exposed);
    float hair = crown * smoothstep(1.65,1.73,p.y);
    float cloth = (1.-smoothstep(1.41,1.51,p.y))
      * (1.-smoothstep(.30,.48,abs(p.x)));
    return vec3(skin,hair,cloth);
  }
  float tggOpeningWeave(vec3 p, vec3 w) {
    float cloth = sin((p.x + p.z*.53) * 880.) * sin((p.y - p.z*.33) * 1160.);
    float fibres = sin((p.x+sin(p.y*22.)*.009+p.z*.4)*990.);
    float pores = sin(p.x*1971.+sin(p.z*1169.)) * sin(p.y*2109.-p.z*1681.);
    return dot(vec3(pores*.000035, fibres*.000080, cloth*.000075),w);
  }
  vec3 tggOpeningPerturb(vec3 eye, vec3 surface, float height) {
    vec3 a=dFdx(eye), b=dFdy(eye);
    vec3 r1=cross(b,surface), r2=cross(surface,a);
    float det=dot(a,r1);
    if(abs(det)<1.0e-11) return surface;
    float dhx=clamp(dFdx(height),-.00028,.00028);
    float dhy=clamp(dFdy(height),-.00028,.00028);
    return normalize(abs(det)*surface-sign(det)*(dhx*r1+dhy*r2));
  }
`;

/** Apply only to a figure-owned material; never mutate the shared glTF. */
export function bindOpeningSurface(material, kind, enabled = true) {
  if (!material?.isMeshStandardMaterial || !OPENING_DETAIL[kind]) return null;
  const signal = { value: enabled ? OPENING_DETAIL[kind] : 0 };
  const parentCompile = material.onBeforeCompile;
  const parentKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => parentKey + '#chester-opening-pbr-1';
  material.onBeforeCompile = (shader, renderer) => {
    parentCompile.call(material, shader, renderer);
    shader.uniforms.tggOpeningDetail = signal;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 tggOpeningBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntggOpeningBind = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+fragment)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        vec3 tggOpeningW = vec3(0.);
        if (tggOpeningDetail > .5) {
          tggOpeningW = tggOpeningWeights();
          roughnessFactor = mix(roughnessFactor,.52,tggOpeningW.x*.82);
          roughnessFactor = mix(roughnessFactor,.68,tggOpeningW.y*.7);
          roughnessFactor = mix(roughnessFactor,.83,tggOpeningW.z*.65);
          if (tggOpeningDetail > 4.5) roughnessFactor = min(.27,roughnessFactor);
        }
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        if(tggOpeningDetail > .5 && tggOpeningDetail < 4.5) {
          vec3 tggFootprint = fwidth(tggOpeningBind);
          float tggFilter = 1.-smoothstep(.00065,.0021,max(tggFootprint.x,max(tggFootprint.y,tggFootprint.z)));
          normal = tggOpeningPerturb(-vViewPosition,normal,tggOpeningWeave(tggOpeningBind,tggOpeningW)*tggFilter);
        }
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if(tggOpeningW.x > 0.) {
          // Soft warm wrap at silhouettes and ears, not fake all-over gloss.
          float tggRim = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          outgoingLight += diffuseColor.rgb*vec3(.022,.008,.006)*tggRim*tggOpeningW.x;
        }
        #include <opaque_fragment>
      `);
  };
  material.needsUpdate = true;
  return { setEnabled: active => { signal.value = active ? OPENING_DETAIL[kind] : 0; } };
}
