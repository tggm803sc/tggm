/** Small context set from the repo's public/geo/chester.json.
 * © OpenStreetMap contributors, ODbL-1.0, extract 2026-12-07.
 * https://www.openstreetmap.org/copyright
 * OSM way-ID and local-coordinate bounding-box centers match the source ring.
 * The game uses the downtown projection, then reduces the oriented horizontal
 * size for collision clearance. Roofs, materials and heights are authored
 * interpretations, not imagery or claims about real building use.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHESTER_DOWNTOWN_SOURCE, CHESTER_DOWNTOWN_BOUNDS, projectChesterDowntown, planChesterDowntown } from './chester-downtown.js';
import { chesterFinish, projectChesterUV } from '../game/chester-residential-materials.js';

export const CHESTER_INFILL_FOOTPRINTS=Object.freeze([
  ['w120426423',-221.75,-435,8.89,3.47,.4636],
  ['w120426424',-158.25,-491.5,10.62,4.55,-2.3758],
  ['w120426629',-102.5,-494.75,9,5.48,.7509],
  ['w928784298',363.5,206.25,17.71,14.53,-.9323],
  ['w928784304',165.5,68.75,7.13,2.19,2.2391],
  ['w928784305',186.25,103.5,4.08,3.13,-2.4837],
  ['w928784306',190.25,131,8.7,3.25,-.9408],
  ['w928784315',402.5,138.5,9.1,7.9,-2.3695],
  ['w928784316',422.25,175.5,4.74,2.19,.588],
  ['w928784318',464,152.75,4.29,3.21,-1.5363],
  ['w928784320',467.75,109,3.95,3.22,0],
  ['w928784323',521.25,46.25,11.16,3.07,1.6626],
  ['w928784325',562.5,104.75,4.24,3.51,-1.5708],
  ['w928784334',99.5,196,6.41,2.69,.7854],
  ['w928793371',401.5,-160.5,8.84,4.45,2.3444],
  ['w1093418997',199,-312.25,6.04,4.1,-.6823],
  ['w1093418998',219.5,-385,13.83,7.03,-.7929],
].map(Object.freeze));

// Include not only collision solids but the full landmark frontages:
// courthouse steps/plaza; shop sidewalks/lamps/angled stalls; connection.
const RESERVED=Object.freeze([
  {minX:-222,maxX:-194,minZ:-183,maxZ:-158},
  {minX:-103,maxX:-69,minZ:-174,maxZ:-146},
  {minX:-166,maxX:-154,minZ:-66,maxZ:-49},
].map(Object.freeze));

const overlaps=(a,b)=>a.minX<b.maxX+1&&a.maxX>b.minX-1&&a.minZ<b.maxZ+1&&a.maxZ>b.minZ-1;

// Conservative slab test. Padding the box by maximum lane radius and an extra
// pedestrian verge covers both road quads and their round junction patches.
export function infillOverlapsRoad(bounds, {from,to,width}) {
  const pad=width/2+1.4;
  let start=0,end=1;
  for (const [axis,min,max] of [['x',bounds.minX-pad,bounds.maxX+pad],['z',bounds.minZ-pad,bounds.maxZ+pad]]) {
    const v=to[axis]-from[axis];
    if (Math.abs(v)<1e-8) {
      if (from[axis]<min||from[axis]>max) return false;
      continue;
    }
    const t0=(min-from[axis])/v,t1=(max-from[axis])/v;
    start=Math.max(start,Math.min(t0,t1));end=Math.min(end,Math.max(t0,t1));
  }
  return start<=end;
}

export function planChesterDowntownInfill({roads=planChesterDowntown(),keepClear=[]}={}) {
  const accepted=[];
  const area=CHESTER_DOWNTOWN_BOUNDS;
  for (const [i,[id,xx,zz,w,d,heading]] of CHESTER_INFILL_FOOTPRINTS.entries()) {
    const {x,z}=projectChesterDowntown([xx,zz]);
    const c=Math.abs(Math.cos(heading)),s=Math.abs(Math.sin(heading));
    // Cover the largest roof eave or projecting trim as well as the wall.
    const hw=c*(w/2+.33)+s*(d/2+.33),hz=s*(w/2+.33)+c*(d/2+.33);
    const bounds={minX:x-hw,maxX:x+hw,minZ:z-hz,maxZ:z+hz,tag:'osm-chester-infill:'+id};
    if(bounds.minX<area.minX||bounds.maxX>area.maxX||bounds.minZ<area.minZ||bounds.maxZ>area.maxZ)continue;
    if([...RESERVED,...keepClear,...accepted.map(o=>o.bounds)].some(b=>overlaps(bounds,b)))continue;
    if(roads.some(road=>infillOverlapsRoad(bounds,road)))continue;
    accepted.push({id,x,z,w,d,heading,bounds,i});
  }
  return accepted;
}

const FAMILY=['#d4c2ad','#c3c6b6','#a4b7b1','#d6c5ad','#beb5ab'];
const TRIM='#d8d0bb', GLASS='#3a5459';

export function buildChesterDowntownInfill(options) {
  const buildings=planChesterDowntownInfill(options);
  const root=new THREE.Group();root.name='chester-downtown-osm-infill';
  root.userData.provenance=CHESTER_DOWNTOWN_SOURCE;
  const bins={brick:[],clapboard:[],shingles:[],solid:[]};
  for (const b of buildings) {
    const {w,d,heading,x,z,i}=b;
    const style=i%5,h=w>12?6.16:(d>5&&style===1)?5.5:2.9+(i%3)*.21;
    const civic=style===2||w>12;
    const wall=civic?'brick':'clapboard';
    function push(kind,color,g,tx,ty,tz,angle=0) {
      if(kind!=='solid')projectChesterUV(g,kind==='brick'?1.22:kind==='shingles'?1.6:2.1,kind==='brick'?.54:1.35);
      const u=g.index?g.toNonIndexed():g;
      if(u!==g)g.dispose();
      u.rotateZ(angle).translate(tx,ty,tz).rotateY(heading).translate(x,0,z);
      const t=new THREE.Color(color),vertices=new Float32Array(u.attributes.position.count*3);
      for(let j=0;j<vertices.length/3;j++)t.toArray(vertices,j*3);
      u.setAttribute('color',new THREE.BufferAttribute(vertices,3));
      bins[kind].push(u);
    }
    const bx=(kind,col,a,b,c,x0,y0,z0,angle)=>push(kind,col,new THREE.BoxGeometry(a,b,c),x0,y0,z0,angle);
    bx(wall,FAMILY[i%FAMILY.length],w,h,d,0,h/2,0);
    bx('solid','#87857a',w+.06,.29,d+.06,0,.145,0);
    const front=d/2+.045;
    if(civic){
      bx('solid','#9c978a',w+.24,.25,d+.22,0,h+.1,0);
      bx('solid',TRIM,w+.19,.076,.12,0,h-.27,front);
      for(let j=0;j<w/.55;j++)bx('solid',TRIM,.13,.18,.10,-w*.45+j*.49,h-.11,front+.05);
    }else{
      const run=w/2+.26,rise=Math.min(run*.45,1.9),slope=Math.atan2(rise,run);
      for(const side of [-1,1]){
        bx('shingles',style===4?'#b5a28d':'#b6b4a9',Math.hypot(run,rise),.105,d+.44,side*run/2,h+rise/2,0,-side*slope);
        bx('solid',TRIM,.12,.14,d+.42,side*(run-.06),h-.045,0);
        const gable=new THREE.Shape();
        gable.moveTo(-w/2,0);gable.lineTo(w/2,0);gable.lineTo(0,rise-.05);gable.closePath();
        const g=new THREE.ShapeGeometry(gable);
        if(side<0)g.rotateY(Math.PI);
        push(wall,FAMILY[i%FAMILY.length],g,0,h,side*(d/2+.025));
      }
    }
    for(const sign of [-1,1]){
      for(const u of [-w*.28,w*.28])for(const y of h>4?[1.68,4.3]:[1.77]){
        const ww=Math.min(w*.2,1.40),zh=sign*front;
        bx('solid',TRIM,ww+.17,1.25,.10,u,y,zh);
        bx('solid',GLASS,ww,.99,.08,u,y,zh+sign*.057);
        bx('solid','#789190',ww*.90,.24,.018,u,y+.29,zh+sign*.104);
        bx('solid',TRIM,.055,1.07,.039,u,y,zh+sign*.108);
        bx('solid',TRIM,ww+.15,.095,.13,u,y-.63,zh+sign*.054);
      }
      bx('solid',TRIM,1.05,2.15,.12,0,1.08,sign*front);
      bx('solid',civic?'#665349':'#455751',.82,1.97,.081,0,1.00,sign*(front+.068));
      bx('solid','#a2895c',.068,.052,.03,.26,1.06,sign*(front+.123));
    }
  }
  for(const [kind,parts] of Object.entries(bins)){
    if(!parts.length)continue;
    const material=new THREE.MeshStandardMaterial({map:kind==='solid'?null:chesterFinish(kind),vertexColors:true,roughness:.85});
    const mesh=new THREE.Mesh(mergeGeometries(parts),material);
    mesh.name='chester-infill-'+kind;mesh.receiveShadow=true;
    parts.forEach(p=>p.dispose());root.add(mesh);
  }
  return {root,colliders:buildings.map(b=>b.bounds),buildings};
}
