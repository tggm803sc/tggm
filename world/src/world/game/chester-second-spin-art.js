/** Original visual dressing for the existing filled Second Spin street facade.
 * Not the canonical indoor Records venue: no door, interaction, or collider
 * is created here. The existing public sidewalk cue remains the only action. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {chesterFinish,projectChesterUV} from './chester-residential-materials.js';

export const SECOND_SPIN_ART_ID='chester-second-spin';
let displayMap;
// Original abstract vinyl and record-sleeve graphics: no external imagery,
// album covers, artist names, logos, music, or copied designs.
export function secondSpinDisplayMap(){
 if(displayMap)return displayMap;
 const w=256,h=64,rgba=new Uint8Array(w*h*4);
 const colors=[[197,112,61],[114,168,151],[197,177,113],[125,137,182]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const column=Math.min(3,Math.floor(x/64)),cx=x%64-32,cy=y-32;
   let color=[35,37,50];
   if(Math.abs(cx)<27&&Math.abs(cy)<27){
     const n=(Math.imul(x+19,11)^Math.imul(y+7,31))&15;
     color=colors[column].map(v=>Math.max(0,Math.min(255,v+n-8)));
     if(Math.abs(cx)>24||Math.abs(cy)>24)color=[57,53,55];
     const r=Math.hypot(cx+2,cy-1);
     if(r<18){
       const groove=Math.floor(r*2.5)%3===0?17:4;
       color=[23+groove,25+groove,27+groove];
       if(r<5.4)color=colors[(column+1)%colors.length];
       if(r<1.15)color=[22,24,28];
     }
   }
   rgba.set([...color,255],(y*w+x)*4);
 }
 const texture=new THREE.DataTexture(rgba,w,h);
 texture.name='chester-second-spin-original-abstract-record-display';
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 displayMap=texture;return texture;
}
export function dressSecondSpinFacade(root,row,body,display){
 if(row.id!=='second-spin')return null;
 // Existing body remains one filled, opaque shell. Courses are .16 m high.
 body.name='chester-second-spin-solid-facade';
 body.material.map=chesterFinish('clapboard');
 projectChesterUV(body.geometry,1.8,.96);
 body.material.needsUpdate=true;
 // Replace only the original window band finish, not its dimensions or the
 // decorative door. Opaque graphic cannot imply a walk-in shop or room.
 display.name='chester-second-spin-opaque-record-display';
 display.material=new THREE.MeshStandardMaterial({map:secondSpinDisplayMap(),color:0xffffff,roughness:.86,metalness:.03,transparent:false});
 const front=row.z-row.d/2,left=row.x-row.w/2+.34,right=row.x+row.w/2-1.86;
 const width=right-left,c=(left+right)/2,parts=[];
 const part=(w,h,d,x,y,z,color)=>{
   const g=new THREE.BoxGeometry(w,h,d).translate(x,y,z);
   const tint=new THREE.Color(color),values=new Float32Array(g.attributes.position.count*3);
   for(let i=0;i<values.length;i+=3){values[i]=tint.r;values[i+1]=tint.g;values[i+2]=tint.b;}
   g.setAttribute('color',new THREE.BufferAttribute(values,3));parts.push(g);
 };
 // All additions stay against the existing shell, above the sidewalk; stop
 // before the decorative door. One visual-only material/mesh, no new solids.
 part(width,.18,.08,c,.11,front-.038,'#8c8279');
 part(width,.055,.07,c,.98,front-.067,'#4b4345');
 part(width,.050,.07,c,2.31,front-.067,'#d3b890');
 for(let i=0;i<=4;i++)part(.046,1.31,.07,left+width*i/4,1.65,front-.068,'#4b4345');
 part(width,.07,.05,c,2.42,front-.028,'#bca581');
 const geometry=mergeGeometries(parts);for(const p of parts)p.dispose();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.05}));
 mesh.name='chester-second-spin-facade-dressing';mesh.receiveShadow=true;
 mesh.userData.artReceipt={id:SECOND_SPIN_ART_ID,original:true,visualOnly:true,nonEnterable:true,pieces:parts.length,drawMeshes:1,triangles:geometry.index.count/3};
 root.add(mesh);return mesh;
}
