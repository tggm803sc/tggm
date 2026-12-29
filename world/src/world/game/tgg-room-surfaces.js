import * as THREE from 'three';

// Per-surface, metre-scale shader. Material instances belong to the scene,
// and no preexisting mesh geometry, wall collision or shared material changes.
const FINISHES = Object.freeze({
  limestone:{tone:'#ddd3bf',kind:0}, sage:{tone:'#82977c',kind:0}, brick:{tone:'#a25d45',kind:1},
  oak:{tone:'#b58d63',kind:2}, carpet:{tone:'#776961',kind:3}, tile:{tone:'#b1b6b4',kind:4},
  plum:{tone:'#605066',kind:0}, 'warm-white':{tone:'#ebe0cc',kind:0},
  'charcoal-carpet':{tone:'#484b53',kind:3}, 'pattern-tile':{tone:'#809b9b',kind:5},
});

function paintedMaterial(id) {
  const finish=FINISHES[id];
  const mat=new THREE.MeshStandardMaterial({
    color:finish.tone, roughness:finish.kind===4?.48:finish.kind===2?.67:.93,
  });
  mat.name='tgg-build-surface-'+id;
  mat.customProgramCacheKey=()=> 'tgg-build-finish-'+finish.kind;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 tggSurfacePosition;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntggSurfacePosition = (modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 tggSurfacePosition;')
      .replace('#include <color_fragment>',/* glsl */`
        #include <color_fragment>
        vec3 tggP=tggSurfacePosition;
        vec2 tggXY=tggP.xz;
        float tggFactor=1.0;
        const int tggPattern=${finish.kind};
        if(tggPattern==1) {
          vec3 d=cross(dFdx(tggP),dFdy(tggP));
          float u=abs(d.x)>abs(d.z)?tggP.z:tggP.x;
          vec2 masonry=vec2(u*3.22 + mod(floor(tggP.y*8.),2.)*.5,tggP.y*8.);
          vec2 mm=abs(fract(masonry)-.5);
          float mortar=smoothstep(.445,.485,max(mm.x,mm.y));
          float tint=.83+.29*fract(sin(dot(floor(masonry),vec2(12.9898,78.233)))*43758.5453);
          diffuseColor.rgb=mix(diffuseColor.rgb*tint,vec3(.57,.51,.41),mortar*.88);
        } else if(tggPattern==2) {
          vec2 board=vec2(tggP.x*5.6,tggP.z*.73);
          board.y+=fract(floor(board.x)*.403);
          float join=smoothstep(.471,.497,max(abs(fract(board.x)-.5),abs(fract(board.y)-.5)));
          float grain=sin(tggP.x*98.+sin(tggP.z*8.)*.61)*.034;
          tggFactor=(.90+.13*fract(sin(floor(board.x)*49.2+floor(board.y)*17.6)*23367.6)+grain)*(1.-join*.33);
        } else if(tggPattern==3) {
          float blur=1.-smoothstep(.009,.039,max(fwidth(tggP.x),fwidth(tggP.z)));
          tggFactor=.98+.045*cos(tggP.x*340.)*cos(tggP.z*370.)*blur;
        } else if(tggPattern==4||tggPattern==5) {
          vec2 cell=abs(fract(tggXY*2.7)-.5);
          tggFactor=1.-smoothstep(.46,.491,max(cell.x,cell.y))*.32;
          if(tggPattern==5)tggFactor*=.73+.27*mod(floor(tggXY.x*2.7)+floor(tggXY.y*2.7),2.);
        }
        diffuseColor.rgb*=tggFactor;
      `);
  };
  return mat;
}

const state = new WeakMap();
/** Structural editor needs the retained per-room base material, not the
 * temporary finish material shared by other floors or walls. */
export function originalBuildSurfaceMaterial(scene,mesh){
 return state.get(scene?.root)?.meshes.find(([node])=>node===mesh)?.[1]??mesh.material;
}
export function finishBuildRoom(scene, finishes = {}) {
  const root=scene?.root;
  if(!root)return;
  const key=JSON.stringify([finishes.wall||'original',finishes.floor||'original']);
  let active=state.get(root);
  if(active?.key===key)return;
  if(active){
    for(const [mesh,original] of active.meshes) mesh.material=original;
    for(const material of active.owned) material.dispose();
  }
  active={key,meshes:[],owned:new Set()};
  const materials=new Map();
  root.traverse(mesh=>{
    const surface=mesh.userData?.buildSurface;
    const id=finishes[surface];
    if(!mesh.isMesh||!surface||!Object.hasOwn(FINISHES,id))return;
    let material=materials.get(id);
    if(!material){material=paintedMaterial(id);materials.set(id,material);active.owned.add(material);}
    active.meshes.push([mesh,mesh.material]);mesh.material=material;
  });
  state.set(root,active);
}
