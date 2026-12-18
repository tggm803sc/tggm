/**
 * Close-range materials for the Chester opening. All detail is original and
 * analytic in bind space, so it stays on moving fabric rather than swimming
 * in screen/world space. The licensed albedo/normal atlases are retained.
 */
export const OPENING_DETAIL = Object.freeze({ skin: 1, hair: 2, fabric: 3, bespoke: 4, eye: 5, footwear: 6 });

const fragment = /* glsl */ `
  uniform float tggOpeningDetail;
  uniform float tggOpeningScale;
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
  vec3 tggOpeningMetres() {
    // The single Jordan atlas is metre-scale; the modular cast GLBs use
    // normalized part coordinates. Scale into comparable thread lengths.
    float scale = tggOpeningDetail == 4. ? 1. :
      tggOpeningDetail == 3. ? .46 : tggOpeningDetail == 6. ? .26 : .16;
    return tggOpeningBind * (tggOpeningScale > 0. ? tggOpeningScale : scale);
  }
  float tggOpeningShoe(vec3 p) {
    if (tggOpeningDetail == 6.) return 1.;
    if (tggOpeningDetail != 4.) return 0.;
    return 1.-smoothstep(.102,.128,p.y);
  }
  float tggBand(vec3 p, float lo, float hi) {
    vec3 footprint = fwidth(p);
    return 1.-smoothstep(lo,hi,max(footprint.x,max(footprint.y,footprint.z)));
  }
  float tggOpeningWeave(vec3 p, vec3 w, float shoe) {
    // Mid-frequency details hold up in normal indoor play; subpixel threads
    // fade before they shimmer across the screen on a moving character.
    float medium = tggBand(p,.0018,.005);
    float fine = tggBand(p,.00065,.0023);
    float twill = sin((p.x*.71 + p.y + p.z*.15) * 515.) *
      (.58 + .42 * cos((p.x - p.y*.46 + p.z*.34)*628.));
    float bomber = sin((p.x + p.z*.47) * 502.) *
      sin((p.y - p.z*.22) * 550.);
    float denim = tggOpeningDetail == 4. ? 1.-smoothstep(.86,.98,p.y) : .37;
    float cloth = mix(bomber, twill, denim) * .000120 * medium;
    cloth += sin((p.x + p.z*.53)*880.) * sin((p.y - p.z*.33)*1160.) * .000043 * fine;
    float strand = sin((p.x + sin(p.y*41.)*.009 + p.z*.38)*445.);
    float hair = strand * .000110 * medium +
      cos((p.x+sin(p.y*22.)*.009+p.z*.4)*990.) * .000055 * fine;
    float pores = sin(p.x*1971.+sin(p.z*1169.)) * sin(p.y*2109.-p.z*1681.);
    float leather = sin(p.x*690.+sin(p.z*140.)) * sin(p.z*623.) * .00014 * medium;
    float ribs = smoothstep(.32,.74,abs(sin((p.z+p.x*.12)*518.))) * .00019 * medium;
    float outsole = 1.-smoothstep(.023,.04,p.y);
    return pores*.000036*fine*w.x + hair*w.y + (cloth*w.z)*(1.-shoe)
      + shoe*mix(leather,ribs,outsole);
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
export function bindOpeningSurface(material, kind, enabled = true, metres = 0) {
  if (!material?.isMeshStandardMaterial || !OPENING_DETAIL[kind]) return null;
  const signal = { value: enabled ? OPENING_DETAIL[kind] : 0 };
  const scale = { value: metres };
  const parentCompile = material.onBeforeCompile;
  const parentKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => parentKey + '#chester-opening-pbr-2';
  material.onBeforeCompile = (shader, renderer) => {
    parentCompile.call(material, shader, renderer);
    shader.uniforms.tggOpeningDetail = signal;
    shader.uniforms.tggOpeningScale = scale;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 tggOpeningBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntggOpeningBind = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+fragment)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        vec3 tggOpeningW = vec3(0.);
        vec3 tggMaterialP = tggOpeningMetres();
        float tggShoe = 0.;
        float tggEye = 0.;
        if (tggOpeningDetail > .5) {
          tggOpeningW = tggOpeningWeights();
          roughnessFactor = mix(roughnessFactor,.52,tggOpeningW.x*.82);
          roughnessFactor = mix(roughnessFactor,.68,tggOpeningW.y*.7);
          roughnessFactor = mix(roughnessFactor,.83,tggOpeningW.z*.65);
          tggShoe = tggOpeningShoe(tggMaterialP);
          roughnessFactor = mix(roughnessFactor,.74,tggShoe*.78);
          tggEye = tggOpeningDetail == 5. ? 1. : 0.;
          if (tggOpeningDetail == 4.) {
            // Shape the reflective highlight around the existing iris/paint,
            // never add a new eye plane in front of the licensed atlas.
            vec3 p = tggMaterialP;
            vec2 socket = vec2((abs(p.x)-.040)/.020,(p.y-1.650)/.011);
            float opening = 1.-smoothstep(.35,1.,dot(socket,socket));
            float tone = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
            tggEye = opening * smoothstep(.046,.069,p.z) * smoothstep(.021,.12,tone);
          }
          roughnessFactor = mix(roughnessFactor,min(.29,roughnessFactor),tggEye*.82);
        }
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        if(tggOpeningDetail > .5 && tggOpeningDetail != 5.) {
          normal = tggOpeningPerturb(-vViewPosition,normal,tggOpeningWeave(tggMaterialP,tggOpeningW,tggShoe));
        }
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if(tggOpeningW.x > 0.) {
          // Soft warm wrap at silhouettes and ears, not fake all-over gloss.
          float tggRim = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          outgoingLight += diffuseColor.rgb*vec3(.036,.014,.010)*tggRim*tggOpeningW.x*(1.-tggEye);
        }
        #include <opaque_fragment>
      `);
  };
  material.needsUpdate = true;
  return { setEnabled: active => { signal.value = active ? OPENING_DETAIL[kind] : 0; } };
}
