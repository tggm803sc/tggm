/** Authored room switches and furniture-sized sliding wardrobes. Scene-local
 * feature state is disposable. The game, not this renderer, owns avatar saves. */
import {
  BufferAttribute, BoxGeometry, Color, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { APPEARANCE_OPTIONS } from '../data/bible.js';

const SITE_STYLES=Object.freeze(['street','studio','chester-varsity','studio-slate','stage-cream','suit']);
const freezeRows=rows=>Object.freeze(rows.map(row=>Object.freeze(row)));
export const CHESTER_SWITCHES=freezeRows([
  {id:'chester-bedroom',label:'bedroom',x:-3.16,z:-1.52,heading:-Math.PI/2,circuit:'chester-bedroom',
    lightBounds:[-8.95,-3.44,-6.98,-.52]},
  {id:'chester-living',label:'living room',x:2.84,z:4.13,heading:-Math.PI/2,circuit:'chester-living',
    lightBounds:[-8.95,2.70,3.6,6.97]},
  {id:'chester-kitchen',label:'kitchen',x:3.16,z:3.36,heading:Math.PI/2,circuit:'chester-kitchen',
    lightBounds:[3.45,8.94,2.95,6.95]},
]);
export const APARTMENT_2B_SWITCHES=freezeRows([
  {id:'2b-main-room',label:'main room',x:9.78,z:1.74,heading:0,circuit:'2b-main-room'},
  {id:'2b-bedroom',label:'bedroom',x:13.31,z:1.74,heading:0,circuit:'2b-bedroom'},
]);
export const CHESTER_WARDROBE=Object.freeze({
  id:'chester-sliding-wardrobe',x:-8.2,z:-1.6,y:0,heading:Math.PI/2,width:1.6,depth:.70,height:2.1,approachAlong:.85,
});
export const APARTMENT_2B_WARDROBE=Object.freeze({
  id:'2b-sliding-wardrobe',x:17.55,z:7.22,y:0,heading:-Math.PI/2,width:1.12,depth:.60,height:1.98,
});

const DISH_WOOD='#624b3b',clamp=n=>Math.max(0,Math.min(1,n));
const byId=id=>APPEARANCE_OPTIONS.outfits.find(o=>o.id===id);
export function nextHomeOutfit(avatar){
  const at=SITE_STYLES.indexOf(avatar?.outfit);
  return byId(SITE_STYLES[(at+1)%SITE_STYLES.length]);
}
export function isHomeWardrobeOutfit(id){return SITE_STYLES.includes(id);}

export function markHomeCircuit(node,id){
  if(node&&id)node.userData.homeCircuit=id;
  // PBR palette materials may be shared with another fixture or room. A
  // circuit owns this copy and never mutates the source material.
  if(node?.isMesh&&id&&node.material?.clone){
    node.material=node.material.clone();
    node.userData.keep=true;
  }
  return node;
}

function painted(parts){
  const geometries=parts.map(([w,h,d,x,y,z,tint])=>{
    const g=new BoxGeometry(w,h,d).translate(x,y,z);
    const c=new Color(tint), arr=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<arr.length;i+=3){arr[i]=c.r;arr[i+1]=c.g;arr[i+2]=c.b;}
    g.setAttribute('color',new BufferAttribute(arr,3));
    return g;
  });
  const result=mergeGeometries(geometries);
  geometries.forEach(g=>g.dispose());return result;
}
function closetPart(parent,name,parts){
  const mesh=new Mesh(painted(parts),new MeshStandardMaterial({vertexColors:true,roughness:.78}));
  mesh.name=name;mesh.userData.keep=true;
  mesh.receiveShadow=true;mesh.castShadow=true;parent.add(mesh);return mesh;
}

/** Only the glass-free wardrobe front moves: the wardrobe casing retains its
 * perimeter collider and the sliding leaf never enters the walking lane. */
export function buildSlidingHomeWardrobe(root,colliders,fixture){
  const {id,x,z,y=0,heading,width:w,depth:d,height:h}=fixture;
  const cabinet=new Group();cabinet.name=id;cabinet.position.set(x,y,z);cabinet.rotation.y=heading;root.add(cabinet);
  const wall=.038,front=d*.50,oneSide=w*.46;
  const caseParts=[
    [w,h,.045,0,h*.5,-d*.49,DISH_WOOD],
    [w,.050,d,0,h-.024,0,'#846952'],
    [w,.07,d,0,.035,0,'#49362a'],
    [wall,h,d,-w*.5+wall*.5,h*.5,0,'#69513f'],
    [wall,h,d,w*.5-wall*.5,h*.5,0,'#69513f'],
    [w,.025,.052,0,h-.06,front+.011,'#4f5050'],
    [w,.024,.052,0,.082,front+.011,'#4f5050'],
    [oneSide,h-.14,.036,w*.236,h*.5,front-.009,'#795542'],
    [oneSide-.112,h-.36,.012,w*.236,h*.5,front+.013,'#8d6850'],
    [w*.79,.018,.018,0,h*.75,0,'#a6a4a0'],
  ];
  for(const [i,c] of ['#793543','#375c70','#d9d4c6'].entries()){
    const xx=-w*.35+i*w*.116;
    caseParts.push([w*.091,h*.325,.12,xx,h*.536,0,c],
      [w*.096,h*.060,.101,xx,h*.685,0,c],
      [w*.087,.018,.065,xx,h*.721,0,'#aea092']);
  }
  for(const i of [0,1])caseParts.push([w*.19,.085,.19,-w*.24,.11+i*.088,-.015,i?'#ddd7ca':'#375c70']);
  const caseMesh=closetPart(cabinet,id+'-casing-stock',caseParts);
  const leaf=closetPart(cabinet,id+'-sliding-leaf',[
    [oneSide,h-.14,.042,0,h*.5,front+.021,'#76543e'],
    [oneSide-.12,h-.37,.012,0,h*.51,front+.045,'#946f50'],
    [.029,.235,.037,oneSide*.31,h*.52,front+.063,'#b38c5a'],
  ]);
  const leafRest=-w*.235;
  const setback=Math.abs(Math.cos(heading))*d/2+Math.abs(Math.sin(heading))*w/2;
  const halfX=Math.abs(Math.cos(heading))*w/2+Math.abs(Math.sin(heading))*d/2;
  // Pocket track remains above the existing collider; no new opening through
  // the back of an enclosure is introduced by drawing the door open.
  colliders.push({minX:x-halfX,maxX:x+halfX,minZ:z-setback,maxZ:z+setback,tag:'wardrobe',minY:y,maxY:y+h});
  const along=Number(fixture.approachAlong)||0;
  const anchor={
    x:x+Math.sin(heading)*(d*.5+.56)+Math.cos(heading)*along,
    z:z+Math.cos(heading)*(d*.5+.56)-Math.sin(heading)*along,
  };
  leaf.position.x=leafRest;
  return {id,root:cabinet,caseMesh,leaf,leafRest,travel:w*.474,mount:fixture,anchor};
}

function compactSwitchGeometry(){
  return painted([
    [.092,.146,.014,0,0,.004,'#e6dacf'],
    [.049,.069,.010,0,0,.015,'#7a7365'],
    [.012,.012,.004,0,.056,.014,'#b0a899'],
    [.012,.012,.004,0,-.056,.014,'#b0a899'],
  ]);
}

/** One instanced draw for plates and one for rockers across all rooms, with
 * no new light sources and no change to the global renderer light budget. */
export function buildHomePhysicalControls(root,rows,wardrobe=null,desk=null){
  if(!root?.isObject3D||!rows.length)return null;
  const plates=new InstancedMesh(compactSwitchGeometry(),new MeshStandardMaterial({
    vertexColors:true,roughness:.52,
  }),rows.length);
  const levers=new InstancedMesh(new BoxGeometry(.033,.053,.021),
    new MeshStandardMaterial({color:'#efeade',roughness:.52}),rows.length);
  plates.name='tgg-home-wall-switch-plates';levers.name='tgg-home-wall-switch-rockers';
  const fixtures=rows.map((spec)=>{
    const points=[],shades=[];
    root.traverse(node=>{
      const [x1,x2,z1,z2]=spec.lightBounds||[];
      const boundLight=node.isPointLight&&x1!==undefined&&
        node.position.x>=x1&&node.position.x<=x2&&node.position.z>=z1&&node.position.z<=z2;
      if(node.isPointLight&&(node.userData.homeCircuit===spec.circuit||boundLight))
        points.push([node,node.intensity]);
      if(node.isMesh&&node.userData.homeCircuit===spec.circuit&&node.material?.emissive)
        shades.push([node,node.material.emissiveIntensity]);
    });
    return {spec,points,shades,on:true,rocker:-.23,
      anchor:{x:spec.x+.51*Math.sin(spec.heading),z:spec.z+.51*Math.cos(spec.heading)}};
  });
  const o=new Object3D();
  function showRocker(i){
    const f=fixtures[i],{x,z,heading}=f.spec;
    o.position.set(x+.025*Math.sin(heading),1.20,z+.025*Math.cos(heading));
    o.rotation.set(f.rocker,heading,0,'YXZ');o.updateMatrix();levers.setMatrixAt(i,o.matrix);
  }
  fixtures.forEach((f,i)=>{
    const {x,z,heading}=f.spec;
    o.position.set(x,1.20,z);o.rotation.set(0,heading,0,'YXZ');o.updateMatrix();plates.setMatrixAt(i,o.matrix);
    showRocker(i);
  });
  root.add(plates,levers);
  let wardrobeAim=0,wardrobeOpen=0;
  const within=(player,anchor,max=.62)=>Math.hypot(player.x-anchor.x,player.z-anchor.z)<=max;
  const fwd=(player,mount)=>(player.x-mount.x)*Math.sin(mount.heading)+(player.z-mount.z)*Math.cos(mount.heading);
  function interaction(localPlayer,outfit){
    const hit=fixtures.find(f=>within(localPlayer,f.anchor,.52)&&fwd(localPlayer,f.spec)>.18);
    if(hit)return {kind:'switch',id:hit.spec.id,prompt:'Press E to turn '+(hit.on?'off':'on')+' the '+hit.spec.label+' lights'};
    if(wardrobe&&within(localPlayer,wardrobe.anchor,.65)&&fwd(localPlayer,wardrobe.mount)>wardrobe.mount.depth*.49){
      if(!wardrobeAim)return {kind:'wardrobe-open',id:wardrobe.id,prompt:'Press E to slide open the wardrobe'};
      if(wardrobeOpen<.92)return {kind:'wait',id:wardrobe.id,prompt:'Sliding the wardrobe open…'};
      const look=nextHomeOutfit(outfit);
      return {kind:'wardrobe-wear',id:wardrobe.id,outfit:look.id,prompt:'Press E to wear '+look.label+' and close the wardrobe'};
    }
    return desk?.interaction(localPlayer)??null;
  }
  function act(action){
    if(action?.kind?.startsWith('desk-'))return desk?.act(action)??false;
    if(action.kind==='switch'){
      const f=fixtures.find(row=>row.spec.id===action.id);
      if(!f)return false;
      f.on=!f.on;return true;
    }
    if(action.id!==wardrobe?.id)return false;
    if(action.kind==='wardrobe-open'){wardrobeAim=1;return true;}
    if(action.kind==='wardrobe-wear'&&wardrobeOpen>=.92){wardrobeAim=0;return true;}
    return false;
  }
  function update(dt,localPlayer,reduced=false){
    desk?.update(localPlayer);
    if(wardrobeAim&&(!localPlayer||!within(localPlayer,wardrobe.anchor,1.50)))wardrobeAim=0;
    const t=reduced?1:clamp((Number(dt)||0)*8);
    let moved=false;
    fixtures.forEach((f,i)=>{
      const target=f.on?-.23:.23;
      if(Math.abs(f.rocker-target)>.0004){
        f.rocker+=(target-f.rocker)*t;
        if(Math.abs(f.rocker-target)<.001)f.rocker=target;
        showRocker(i);moved=true;
      }
      const lightLevel=clamp((.23-f.rocker)/.46);
      for(const [point,initial] of f.points)point.intensity=initial*lightLevel;
      for(const [mesh,initial] of f.shades)mesh.material.emissiveIntensity=initial*lightLevel;
    });
    if(moved)levers.instanceMatrix.needsUpdate=true;
    if(wardrobe&&Math.abs(wardrobeOpen-wardrobeAim)>.0004){
      wardrobeOpen+=(wardrobeAim-wardrobeOpen)*t;
      if(Math.abs(wardrobeOpen-wardrobeAim)<.001)wardrobeOpen=wardrobeAim;
      wardrobe.leaf.position.x=wardrobe.leafRest+wardrobe.travel*wardrobeOpen;
    }
  }
  return {interaction,act,update,suspendDesk:desk?()=>desk.reset():undefined,snapshot:()=>({
    desk:desk?.snapshot()??null,
    switches:Object.fromEntries(fixtures.map(f=>[f.spec.id,{
      on:f.on,rocker:f.rocker,lights:f.points.map(([node])=>node.intensity),
      glow:f.shades.map(([node])=>node.material.emissiveIntensity),approach:{...f.anchor},
    }])),
    wardrobe:wardrobe?{id:wardrobe.id,open:wardrobeOpen,leafX:wardrobe.leaf.position.x,
      approach:{...wardrobe.anchor}}:null,
  })};
}
