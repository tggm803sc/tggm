/**
 * Convert only the olive jacket and blue jeans texels of the licensed
 * starter figure. The single original atlas also contains the face, hair,
 * sweater and sneakers, so tinting the whole material changes the person.
 * This is one shader sample, using the existing full and mobile textures.
 */
import { Color, ShaderChunk } from 'three';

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
  // Tailoring detail in bind-pose space follows the existing skinning. Keep
  // the seam near the centre back and soften its edges as it gets smaller
  // on screen so the follow camera does not show a sparkling one-pixel line.
  float seamDistance = abs(tggRest.x);
  float seamAA = clamp(fwidth(tggRest.x), 0.002, 0.022);
  float seamCore = 1.0 - smoothstep(0.005, 0.012 + seamAA, seamDistance);
  float seamEdge = 1.0 - smoothstep(0.020, 0.034 + seamAA, seamDistance);
  float seamCoverage = 1.0 - smoothstep(0.012, 0.035, seamAA);
  jacketTint *= 1.0 + backJacket * seamCoverage * (0.062 * seamEdge - 0.145 * seamCore);
  vec3 denimTint = tggDenim * clamp(0.53 + shade * 10.5, 0.53, 1.65);
  sampledDiffuseColor.rgb = mix(original, jacketTint, max(garmentJacket * 0.88, backJacket * 0.96));
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, denimTint, garmentDenim * 0.8);
  diffuseColor *= sampledDiffuseColor;
`);

/** Apply private material overrides; don't allocate new GPU textures or
 * change another figure sharing the asset. Caller owns the returned materials. */
export function applyStarterWardrobe(model, outfit) {
  if (!outfit?.top || !outfit?.bottom) return [];
  const privateMaterials = new Map();
  const jacket = new Color(outfit.top);
  const denim = new Color(outfit.bottom);
  function adjust(source) {
    if (!source?.map || !source.isMeshStandardMaterial) return source;
    if (privateMaterials.has(source)) return privateMaterials.get(source);
    const material = source.clone();
    const sourceKey = source.customProgramCacheKey();
    material.customProgramCacheKey = () => sourceKey + '#tgg-starter-wardrobe-v3';
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile.call(material, shader, renderer);
      shader.uniforms.tggJacket={value:jacket};
      shader.uniforms.tggDenim={value:denim};
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tggRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntggRest = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tggRest;\nuniform vec3 tggJacket;\nuniform vec3 tggDenim;')
        .replace('#include <map_fragment>', shaderMap);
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
