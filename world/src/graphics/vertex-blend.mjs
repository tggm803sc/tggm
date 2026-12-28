// Original TGG material contract; no dependency, I/O, renderer mutation or mesh displacement.
export const TGG_LAYERS=Object.freeze([
 Object.freeze({name:'asphalt',color:[0.16,0.18,0.20],roughness:0.88,normal:[0,1,0]}),
 Object.freeze({name:'concrete',color:[0.48,0.46,0.42],roughness:0.73,normal:[0.05,0.99,0]}),
 Object.freeze({name:'soil',color:[0.25,0.16,0.09],roughness:0.96,normal:[-0.08,0.99,0.04]}),
 Object.freeze({name:'wear',color:[0.36,0.31,0.25],roughness:0.54,normal:[0.02,0.99,-0.04]})
]);
const clamp=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
const checkCount=n=>{if(!Number.isInteger(n)||n<2||n>4)throw Error('layer_count_2_to_4_required')};
export function normalizeWeights(input,count=4){
 checkCount(count); if(!input||input.length!==4)throw Error('rgba_required');
 const a=Array.from(input,(x,i)=>i<count?clamp(x):0);
 const total=a.reduce((sum,x)=>sum+x,0);
 return total>0?a.map(x=>x/total):[1,0,0,0];
}
export function srgbToLinear(v){v=clamp(v);return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}
const unit=v=>{const l=Math.hypot(...v);return l>1e-8?v.map(x=>x/l):[0,1,0]};
export function blendSurface(input,layers=TGG_LAYERS){
 const w=normalizeWeights(input,layers.length);
 let color=[0,0,0],normal=[0,0,0],roughness=0;
 layers.forEach((l,i)=>{
  const n=unit(l.normal);
  l.color.forEach((v,k)=>color[k]+=srgbToLinear(v)*w[i]);
  n.forEach((v,k)=>normal[k]+=v*w[i]);
  roughness+=clamp(l.roughness)*w[i];
 });
 return {color,roughness,normal:unit(normal)};
}
// Deterministic world-space edge: equal coordinates produce equal boundary weights.
export function transitionWeights(x,z,{layerCount=4}={}){
 if(!Number.isFinite(x)||!Number.isFinite(z))throw Error('finite_world_position_required');
 const curb=clamp((x+0.75)/1.5), soil=clamp((x-1.25)/1.5), wear=0.18*clamp((1-Math.abs(z)/2));
 return normalizeWeights([(1-curb)*(1-wear),curb*(1-soil)*(1-wear),soil*(1-wear),wear],layerCount);
}
// Pure brush result; duplicated vertices at shared world positions receive equal weights
// if their prepaint weights match. Only weights change, never positions or indices.
export function paintWeights(weights,point,{center,radius,strength,layer,layerCount=4}){
 checkCount(layerCount); if(!Number.isInteger(layer)||layer<0||layer>=layerCount||!Number.isFinite(radius)||radius<=0||
 !Array.isArray(point)||point.length!==3||!point.every(Number.isFinite)||!Array.isArray(center)||center.length!==3||!center.every(Number.isFinite))throw Error('invalid_brush');
 const w=normalizeWeights(weights,layerCount),d=Math.hypot(...point.map((x,i)=>x-center[i]));
 const amount=clamp(strength)*clamp(1-d/radius);
 return normalizeWeights(w.map((x,i)=>x*(1-amount)+(i===layer?amount:0)),layerCount);
}
export function createTransitionMesh(){
 const positions=[],indices=[],weights=[];
 for(let z=-2;z<=2;z++)for(let x=-3;x<=3;x++){
  positions.push(x,0,z);weights.push(...transitionWeights(x,z));
 }
 for(let z=0;z<4;z++)for(let x=0;x<6;x++){
  const a=z*7+x,b=a+1,c=a+7,d=c+1;indices.push(a,c,b,b,c,d);
 }
 return {positions,indices,weights};
}
// For portable glTF/TV previews, bake normalized weights into linear RGB and normals.
// COLOR_0 alpha is not used for transparency. One opaque material, no custom shader.
// Per-pixel roughness blend is intentionally unavailable in this fallback.
export function bakeFallback(mesh,layers=TGG_LAYERS){
 const colors=[],normals=[];
 for(let i=0;i<mesh.weights.length;i+=4){
  const s=blendSurface(mesh.weights.slice(i,i+4),layers);
  colors.push(...s.color,1);normals.push(...s.normal);
 }
 return {...mesh,colors,normals,roughness:0.8};
}
