/** Chester's authored residential lots from real gameplay metre coordinates.
 * The same grouped surfaces render before and after the porch handoff.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOUSES, chesterResidentialLot } from '../life/neighborhood.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

const swatches = [
  ['#94a48f','#dedbca','#253f3c'],
  ['#dfc5a8','#f5ebd5','#49352b'],
  ['#d4d3c6','#d6cbb3','#3a3430'],
  ['#9daac0','#dedbd7','#30414e'],
  ['#d0b38f','#f2e2c2','#753f2e'],
  ['#88a5aa','#dfe1d7','#2d3f43'],
];
const surface = (kind, opts={}) => new THREE.MeshStandardMaterial({
  name:'chester-lot-finish-'+kind, map:kind ? chesterFinish(kind) : null, roughness:.94, vertexColors:true,...opts,
});
const bucketMaterials = {
  siding:surface('clapboard'),
  brick:surface('brick'),
  shingles:surface('shingles'),

  panes:surface(null,{roughness:.25,metalness:.09}),
  concrete:surface('concrete'),
};

export function buildChesterResidentialBlock() {
  const root=new THREE.Group();
  root.name='chester-residential-block';
  const bins = Object.fromEntries(Object.keys(bucketMaterials).map(key=>[key,[]]));
  function add(kind, geometry, color, transform, metres) {
    if (metres) projectChesterUV(geometry,...metres);
    if (kind==='trim') {
      const uv=geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setY(i,.065+uv.getY(i)*.028);
    }
    transform(geometry);
    const paint=new THREE.Color(color);
    const p=geometry.attributes.position;
    const c=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++) paint.toArray(c,i*3);
    geometry.setAttribute('color',new THREE.BufferAttribute(c,3));
    bins[kind==='trim'?'siding':kind].push(geometry);
  }
  HOUSES.filter(row=>!row.player).forEach((row,i)=>{
    const [wall,trim,paint]=swatches[i];
    const w=row.w, d=row.d;
    const h = [2.93,3.30,2.84,3.16,2.95,3.25][i];
    const gableFront = i%2===0;
    const {facesNorth:southLot,drive,lot,roadEdge}=chesterResidentialLot(row);
    const angle = southLot ? Math.PI : 0;
    const foot = d*.5;
    const front = foot + .034;
    const plank = [2.0,1.2], bond=[1.03,.50], shingle=[1.35,1.25], concrete=[2.4,2.4];
    const bx=(kind,color,ww,hh,dd,x,y,z,metres=null,pitch=0,roll=0)=>{
      add(kind,new THREE.BoxGeometry(ww,hh,dd),color,g=>g.rotateX(pitch).rotateZ(roll)
        .translate(x,y,z).rotateY(angle).translate(row.x,0,row.z),metres);
    };
    bx(i===2?'brick':'siding',i===2?'#ece5d4':wall,w,h-.30,d,0,(h+.30)*.5,0,i===2?bond:plank);
    bx('brick','#a99b83',w+.08,.47,d+.08,0,.235,0,bond);
    bx('trim',trim,w+.10,.065,d+.09,0,.50,0);
    // Alternate cross and long gables; all roof mass stays above the collider.
    const run=(gableFront?w:d)*.5+.42;
    const span=(gableFront?d:w)+.73;
    const rise=Math.min(2.45,run*(i%3===1?.46:.53));
    const r=Math.hypot(run,rise);
    for(const s of [-1,1]){
      const pitch=s*Math.atan2(rise,run);
      if(gableFront){
        bx('shingles','#e5e0d2',r,.13,span,s*run*.5,h+rise*.5,0,shingle,0,-pitch);
        bx('trim',trim,r,.17,.10,s*run*.5,h+rise*.5,span*.5-.045,null,0,-pitch);
        bx('trim',trim,.14,.15,span,s*run,h-.035,0);
      } else {
        bx('shingles','#dfdcd2',span,.13,r,0,h+rise*.5,s*run*.5,shingle,pitch);
        bx('trim',trim,span,.15,.14,0,h-.035,s*run);
        for(const xx of [-span*.5,span*.5]) bx('trim',trim,.11,.15,r,xx,h+rise*.5,s*run*.5,null,pitch);
      }
      const edge=(gableFront?w:d)*.5;
      const triangle=new THREE.Shape();
      triangle.moveTo(-edge,0);
      triangle.lineTo(edge,0);
      triangle.lineTo(0,rise-.09);
      triangle.closePath();
      const geometry=new THREE.ShapeGeometry(triangle);
      add('siding',geometry,wall,g=>g.rotateY(gableFront ? (s===1?0:Math.PI):s*Math.PI*.5)
        .translate(gableFront?0:s*(w*.5+.015),h-.02,gableFront?s*(d*.5+.015):0)
        .rotateY(angle).translate(row.x,0,row.z),[2,1.2,'z']);
    }
    bx('shingles','#b0aaa0',gableFront?.18:span,.11,gableFront?span:.18,0,h+rise,0,shingle);
    const chimneyX=w*(i%2?.27:-.28);
    bx('brick','#c1ad99',.62,1.95,.68,chimneyX,h+1.17,-1.38,bond);
    bx('trim','#aeb1a4',.76,.10,.81,chimneyX,h+2.17,-1.38);

    for(const offset of [-w*.28,w*.28]){
      const winW=i%2?1.78:1.53;
      const cy=1.72, winH=1.30;
      bx('trim',trim,winW+.17,winH+.14,.115,offset,cy,front);
      bx('panes','#293d43',winW,winH,.042,offset,cy,front+.072);
      // Recessed glazing, an apparent sky reflection and dim linen curtains.
      bx('panes','#78969d',winW-.105,.36,.015,offset,cy+.42,front+.098);
      for(const s of [-1,1]){
        bx('panes','#4f5b53',.15,winH-.07,.018,offset+s*(winW*.5-.12),cy,front+.099);
        bx('trim',paint,.24,winH,.049,offset+s*(winW*.5+.22),cy,front+.027);
        for(let k=0;k<6;k++) bx('trim','#414138',.20,.023,.025,offset+s*(winW*.5+.22),cy-.50+k*.20,front+.062);
      }
      bx('trim',trim,.066,winH,.059,offset,cy,front+.118);
      bx('trim',trim,winW,.052,.060,offset,cy,front+.118);
      bx('trim',trim,winW+.34,.091,.284,offset,cy-winH*.5-.070,front+.047);
    }
    const doorX=i%2===0?.23:-.44;
    bx('trim',trim,1.37,2.26,.11,doorX,1.13,front);
    bx('trim',paint,1.12,2.10,.12,doorX,1.08,front+.06);
    bx('panes','#78969d',.69,.26,.035,doorX,1.83,front+.129);
    for(const s of [-1,1]) bx('trim',paint,.28,.58,.034,doorX+s*.25,.56,front+.13);
    bx('trim','#c39760',.045,.045,.05,doorX+.42,1.03,front+.134);
    bx('concrete','#dad5c3',2.15,.16,.73,doorX,.078,front+.31,concrete);
    // Walks face Main Street even where the houses sit south of the road.
    const walkD=Math.max(1.2,Math.abs(drive.z-row.z)-foot);
    bx('concrete','#d2cdbb',1.12,.05,walkD,doorX,.02,foot+walkD*.5,concrete);
    for(const side of [-1,1]){
      bx('trim',trim,.13,h,.15,side*(w*.5+.015),h*.5,front);
      // Plain side walls still have real glazing and projecting stone sills.
      bx('trim',trim,.11,1.24,1.52,side*(w*.5+.03),1.79,-1.08);
      bx('panes','#445f67',.035,1.06,1.24,side*(w*.5+.097),1.79,-1.08);
      bx('trim',trim,.23,.10,1.72,side*(w*.5+.08),1.17,-1.08);
    }
    if(row.driveway){
      // Long private drive, side apron and concrete connection to Main.
      const dgeo = new THREE.BoxGeometry(drive.width,.065,drive.length+.05);
      add('concrete',dgeo,'#b8b8ac',g=>g.translate(drive.x,.031,drive.z),concrete);
      const end=southLot ? drive.maxZ-1.8 : drive.minZ+1.8;
      const apron=new THREE.BoxGeometry(5.4,.062,3.6);
      add('concrete',apron,'#a9a79c',g=>g.translate(drive.x,.03,end),concrete);
      const mailboxZ=roadEdge+(southLot ? 2.75 : -2.75);
      const mailboxX=drive.x+drive.width*.5+.52;
      const worldBox=(color,w,h,d,x,y,z)=>add('trim',new THREE.BoxGeometry(w,h,d),color,g=>g.translate(x,y,z));
      worldBox('#736851',.13,1.01,.13,mailboxX,.505,mailboxZ);
      worldBox(paint,.31,.25,.47,mailboxX,1.08,mailboxZ);
      worldBox('#b85349',.03,.19,.06,mailboxX+.16,1.16,mailboxZ);
      const fenceZ=southLot ? lot.maxZ : lot.minZ;
      for(let x=lot.minX;x<lot.maxX;x+=3.6) {
        worldBox('#ad9d81',.12,1.03,.12,x,.515,fenceZ);
        for(const y of [.33,.76]) worldBox('#c0b097',3.46,.08,.056,x+1.8,y,fenceZ);
      }
    }
  });
  for(const [kind, parts] of Object.entries(bins)) {
    const indexed = parts.map(g=>g.index ? g.toNonIndexed() : g);
    const mesh=new THREE.Mesh(mergeGeometries(indexed),bucketMaterials[kind]);
    mesh.name='chester-residential-'+kind;
    mesh.receiveShadow=true;
    root.add(mesh);
    for(const g of new Set([...indexed,...parts])) g.dispose();
  }
  return root;
}
