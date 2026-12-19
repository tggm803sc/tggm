/**
 * Convert only the olive jacket and blue jeans texels of the licensed
 * starter figure. The single original atlas also contains the face, hair,
 * sweater and sneakers, so tinting the whole material changes the person.
 * This is one shader sample, using the existing full and mobile textures.
 */
import { Color, ShaderChunk } from 'three';
import { STARTER_VISUAL_FIELDS } from './cast-visual-finish.js';
import { enhancedHairId } from '../avatar/grooming.js';

const thresholds = Object.freeze({
  jacket: [[0.62,0.82],[1.04,1.23],[1.12,1.40],[0.010,0.022],[0.18,0.42]],
  denim: [[1.18,1.50],[1.14,1.38],[0.14,0.28]],
});
const smooth = (a,b,x) => {
  const z=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return z*z*(3-2*z);
};

/** Inspect representative linear-space texels in regression tests. */
export function starterClothWeights({r,g,b}) {
  const r0=Math.max(r,0.001),g0=Math.max(g,0.001),b0=Math.max(b,0.001);
  const [j0,j1,j2,j3,j4]=thresholds.jacket;
  const [d0,d1,d2]=thresholds.denim;
  return {
    jacket:smooth(...j0,g/r0)*(1-smooth(...j1,g/r0))*smooth(...j2,g/b0)*smooth(...j3,r)*(1-smooth(...j4,r)),
    denim:smooth(...d0,b/g0)*smooth(...d1,g/r0)*(1-smooth(...d2,b)),
  };
}
const glPair = ([a,b]) => a.toFixed(3)+', '+b.toFixed(3);
const [j0,j1,j2,j3,j4]=thresholds.jacket.map(glPair);
const [d0,d1,d2]=thresholds.denim.map(glPair);
const groomingVertex=`
  tggRest = position;
  // Casual Man's baked, swooping fringe shares the skin mesh. Compress that
  // silhouette to the scalp only under explicit removable grooming/headwear.
  // Bind-space gates keep the original forehead, eyes, ears and pose intact.
  vec3 scalp = vec3(-0.008,1.700,-0.021);
  vec3 fit = vec3(0.081,0.100,0.095);
  vec3 nfit = (position - scalp) / fit;
  float radius = length(nfit);
  float front = smoothstep(0.012,0.059,position.z);
  float crownMask = smoothstep(1.664 + front * 0.041, 1.706 + front * 0.021, position.y);
  if (radius > 1.0) transformed = mix(position, scalp + nfit/radius*fit, tggClipGroom * crownMask);
`;
const shaderMap = ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;', `
  vec3 original = sampledDiffuseColor.rgb;
  vec3 safeChannels = max(original, vec3(0.001));
  float gOverR = original.g / safeChannels.r;
  float garmentJacket = smoothstep(${j0}, gOverR) * (1.0 - smoothstep(${j1}, gOverR))
    * smoothstep(${j2}, original.g / safeChannels.b) * smoothstep(${j3}, original.r) * (1.0 - smoothstep(${j4}, original.r));
  float garmentDenim = smoothstep(${d0}, original.b / safeChannels.g) * smoothstep(${d1}, gOverR)
    * (1.0 - smoothstep(${d2}, original.b));
  // The centre back of this specific scan is the jacket. Use its bind-pose
  // position to catch warm atlas specks there that a hue mask would miss.
  // Fade out short of the collar, hem, open front, and hands.
  float backJacket = smoothstep(0.94, 1.02, tggRest.y) * (1.0 - smoothstep(1.43, 1.51, tggRest.y))
    * (1.0 - smoothstep(0.20, 0.26, abs(tggRest.x)))
    * (1.0 - smoothstep(-0.08, -0.035, tggRest.z));
  // Preserve weave and moving highlights; attenuate large baked scan spots.
  float shade = dot(original, vec3(0.2126, 0.7152, 0.0722));
  float jacketShade = mix(shade, min(shade, 0.132), backJacket);
  vec3 jacketTint = tggJacket * clamp(0.43 + jacketShade * 7.8, 0.43, 1.72);
  vec3 denimTint = tggDenim * clamp(0.53 + shade * 10.5, 0.53, 1.65);
  sampledDiffuseColor.rgb = mix(original, jacketTint, max(garmentJacket * 0.88, backJacket * 0.96));
  float pantsBand = smoothstep(0.12, 0.19, tggRest.y)
    * (1.0 - smoothstep(0.88, 0.96, tggRest.y)) * (1.0 - smoothstep(0.24, 0.29, abs(tggRest.x)));
  float shortsBelowHem = pantsBand * (1.0 - smoothstep(0.48, 0.51, tggRest.y)) * tggIsShorts;
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, denimTint, max(garmentDenim * 0.8, pantsBand * tggHasBottom * .94));
  // Retain the licensed skinned silhouette. The jersey hem, calf material and
  // sock band are painted in bind space, so they follow the legs while bent.
  vec3 calfTint = tggShortsSkin * clamp(.72 + shade * 3.1, .72, 1.34);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, calfTint, shortsBelowHem);
  float sock = smoothstep(.111,.129,tggRest.y) * (1.0-smoothstep(.211,.230,tggRest.y))
    * (1.0-smoothstep(.23,.28,abs(tggRest.x))) * tggIsShorts;
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(.65,.66,.63) * (.72 + shade*.8), sock);
  float hem = smoothstep(.505,.511,tggRest.y) * (1.0-smoothstep(.528,.535,tggRest.y));
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, tggBottomTrim * (0.65 + shade * 1.8), hem * pantsBand * tggIsShorts);
  // The approved full and mobile casual-man meshes both use metre-scale
  // bind positions (sole 0, head 1.80). This mask follows the skinned shoe
  // in every animation instead of tinting the legs or the whole atlas.
  float shoe = (1.0 - smoothstep(0.102, 0.128, tggRest.y)) * tggHasSneakers;
  float sole = 1.0 - smoothstep(0.022, 0.031, tggRest.y);
  vec3 dropShoe = mix(tggSneaker, tggSole, sole) * clamp(0.66 + shade * 3.0, 0.66, 1.36);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, dropShoe, shoe * 0.96);

  // Crew piping runs across the back only, so jeans, hands, face and the
  // original shirt do not pick up the secondary apparel colour.
  float stripe = smoothstep(1.296, 1.306, tggRest.y) * (1.0 - smoothstep(1.323, 1.333, tggRest.y));
  vec3 dropTrim = tggJacketTrim * clamp(0.62 + shade * 3.8, 0.62, 1.38);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, dropTrim, backJacket * stripe * tggHasCrew);
  // A hoodie takes over the front of the same animated cloth; the hand and
  // collar stay on the original atlas. Do not recolor skin or body materials.
  float hoodFront = smoothstep(0.94, 1.03, tggRest.y) * (1.0 - smoothstep(1.40, 1.48, tggRest.y))
    * (1.0 - smoothstep(0.16, 0.25, abs(tggRest.x))) * smoothstep(-0.02, 0.07, tggRest.z);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, jacketTint, hoodFront * tggHoodie * 0.97);
  float nape = smoothstep(-0.055, 0.058, tggRest.z);
  float hairMask = smoothstep(1.675 + nape * 0.065, 1.727 + nape * 0.034, tggRest.y);
  hairMask *= 1.0 - smoothstep(0.07, 0.17, shade);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, tggHairTint * clamp(0.43 + shade * 11., 0.45, 1.18), hairMask * tggHasHairTint);
  if(tggStarterVisual > .5) {
    vec4 visual=tggVisualZones(tggRest,shade);
    // Regional warmth retains the source skin palette. Pick out cheek and
    // orbital form rather than lifting all skin or painting over the mouth.
    float skin=visual.z*(1.-hairMask);
    sampledDiffuseColor.rgb *= vec3(1.+.11*skin,1.-.045*skin,1.-.035*skin);
    float cheekPlane=tggVisualBand(abs(tggRest.x),.018,.074)*tggVisualBand(tggRest.y,1.577,1.613);
    sampledDiffuseColor.rgb *= 1.-.12*cheekPlane*visual.x;
    float orbital=visual.y*visual.x*(1.-smoothstep(.06,.25,shade));
    sampledDiffuseColor.rgb *= 1.-.13*orbital;
    // Fitted jacket stitch and contrasting ankle welt ride the animated bind
    // pose; no silhouette/fit/texture or sneaker palette is replaced.
    float frontSeam=tggVisualBand(abs(tggRest.x),.119,.147)*smoothstep(.023,.083,tggRest.z)
      *smoothstep(1.04,1.12,tggRest.y)*(1.-smoothstep(1.37,1.42,tggRest.y))
      *max(garmentJacket,hoodFront*tggHoodie);
    sampledDiffuseColor.rgb *= 1.-.23*frontSeam;
    sampledDiffuseColor.rgb += .028*frontSeam*tggJacketTrim;
    float welt=tggVisualBand(tggRest.y,.027,.043)*visual.w;
    sampledDiffuseColor.rgb *= 1.-.24*welt;
    float laces=tggVisualBand(tggRest.z,.050,.111)*tggVisualBand(tggRest.y,.057,.091)
      *tggVisualBand(abs(tggRest.x),.073,.149)*visual.w;
    sampledDiffuseColor.rgb += .018*laces;
  }
  diffuseColor *= sampledDiffuseColor;
`);

/** Apply private material overrides; don't allocate new GPU textures or
 * change another figure sharing the asset. Caller owns the returned materials. */
export function applyStarterWardrobe(model, outfit, gear = {}, drip = {}, skinColor, fit='casual-man-cc0') {
  if (!outfit?.top || !outfit?.bottom) return [];
  const privateMaterials = new Map();
  const jacket = new Color(drip.top?.color || gear.jacketColor || outfit.top);
  const denim = new Color(drip.bottom?.color || outfit.bottom);
  function adjust(source) {
    if (!source?.map || !source.isMeshStandardMaterial) return source;
    if (privateMaterials.has(source)) return privateMaterials.get(source);
    const material = source.clone();
    const sourceKey = source.customProgramCacheKey();
    material.customProgramCacheKey = () => sourceKey + '#tgg-starter-wardrobe-v7';
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile.call(material, shader, renderer);
      shader.uniforms.tggJacket={value:jacket};
      shader.uniforms.tggDenim={value:denim};
      shader.uniforms.tggHasBottom={value:drip.bottom?.color ? 1 : 0};
      shader.uniforms.tggBottomTrim={value:new Color(drip.bottom?.trim || outfit.bottom)};
      shader.uniforms.tggIsShorts={value:drip.bottom?.id==='uptown-shorts' ? 1 : 0};
      shader.uniforms.tggShortsSkin={value:new Color(skinColor || '#977054')};
      shader.uniforms.tggSneaker={value:new Color(drip.sneakers?.color || gear.sneakerColor || outfit.shoes || '#202020')};
      shader.uniforms.tggSole={value:new Color(drip.sneakers?.trim || gear.soleColor || '#eeeeee')};
      shader.uniforms.tggJacketTrim={value:new Color(drip.top?.trim || gear.jacketTrim || outfit.top)};
      shader.uniforms.tggHasSneakers={value:drip.sneakers?.color || gear.sneakerColor ? 1 : 0};
      shader.uniforms.tggHasCrew={value:drip.top?.trim || gear.jacketColor ? 1 : 0};
      shader.uniforms.tggClipGroom={value:fit==='casual-man-cc0' && (drip.hat?.color || enhancedHairId(drip.hair?.id)) ? 1 : 0};
      shader.uniforms.tggHairTint={value:new Color(drip.hairColor?.color || '#21191a')};
      shader.uniforms.tggHasHairTint={value:drip.hairColor?.color ? 1 : 0};
      shader.uniforms.tggStarterVisual={value:fit==='casual-man-cc0'?1:0};
      shader.uniforms.tggHoodie={value:drip.top?.id?.endsWith('hoodie') ? 1 : 0};
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tggRest;\nuniform float tggClipGroom;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + groomingVertex);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tggRest;\nuniform vec3 tggJacket;\nuniform vec3 tggDenim;\nuniform float tggHasBottom;\nuniform vec3 tggBottomTrim;\nuniform float tggIsShorts;\nuniform vec3 tggShortsSkin;\nuniform vec3 tggSneaker;\nuniform vec3 tggSole;\nuniform vec3 tggJacketTrim;\nuniform float tggHasSneakers;\nuniform float tggHasCrew;\nuniform vec3 tggHairTint;\nuniform float tggHasHairTint;\nuniform float tggHoodie;\nuniform float tggStarterVisual;\n' + STARTER_VISUAL_FIELDS)
        .replace('#include <map_fragment>', shaderMap)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          if(tggStarterVisual > .5){
            float faceRough=tggVisualZones(tggRest,.18).x;
            float eyeShape=tggVisualZones(tggRest,.18).y;
            roughnessFactor=mix(roughnessFactor,.68,.42*faceRough);
            roughnessFactor=mix(roughnessFactor,.36,.71*faceRough*eyeShape);
            float soleShape=1.-smoothstep(.028,.048,tggRest.y);
            roughnessFactor=mix(roughnessFactor,.82,.25*soleShape);
          }
        `);
    };
    privateMaterials.set(source, material);
    return material;
  }
  model.traverse(mesh=>{
    if (!mesh.isSkinnedMesh) return;
    mesh.material=Array.isArray(mesh.material) ? mesh.material.map(adjust) : adjust(mesh.material);
  });
  return [...privateMaterials.values()];
}
