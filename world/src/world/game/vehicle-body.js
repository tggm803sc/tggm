import * as THREE from 'three';
import { getProfile } from './vehicle-geometry.js';
import { paintMaterial, glassMaterial, plasticMaterial } from './vehicle-materials.js';
// Closed loft with rounded cross sections, longitudinal axis +Z.
function loft(sections,material,name){
 const vertices=[],indices=[],n=12;
 for(const [z,w,b,t] of sections)for(let i=0;i<n;i++){
 const a=i*2*Math.PI/n;
 vertices.push(w*Math.sign(Math.cos(a))*Math.pow(Math.abs(Math.cos(a)),.45),(b+t)/2+(t-b)/2*Math.sign(Math.sin(a))*Math.pow(Math.abs(Math.sin(a)),.45),z);
 }
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;indices.push(a,b,c,b,d,c);}
 for(let i=1;i<n-1;i++){indices.push(0,i+1,i);const k=(sections.length-1)*n;indices.push(k,k+i,k+i+1);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,material);m.name=name;return m;
}
export function buildBody(id){
 const p=getProfile(id),g=new THREE.Group();g.name=id+'-body';
 const {length:L,width:W,height:H,cabin}=p;
 const tall=['van','suv','truck'].includes(cabin),coupe=cabin==='coupe';
 const belt=H*(tall?.48:.53),bottom=p.wheelRadius*.85;
 const paint=paintMaterial(),trim=plasticMaterial(),glass=glassMaterial();
 const body=loft([[-L*.5,W*.36,bottom,belt*.85],[-L*.43,W*.48,bottom,belt],[-L*.28,W*.49,bottom,belt], [L*.22,W*.49,bottom,belt],[L*.42,W*.46,bottom,belt*.95],[L*.5,W*.35,bottom,belt*.75]],paint,'chassis');g.add(body);
 const rear=cabin==='van'?-.46:cabin==='truck'?-.12:coupe?-.31:-.35;
 const front=cabin==='van'?.39:.22;
 const roofRear=cabin==='van'?-.42:rear+.09,roofFront=front-(tall?.07:.13);
 const cabinSections=[[L*rear,W*.39,belt,belt+.04],[L*roofRear,W*.38,belt,H*.96],[L*roofFront,W*.36,belt,H],[L*front,W*.4,belt,belt+.04]];
 const canopy=loft(cabinSections,glass,'windshield');g.add(canopy);
 const roof=loft([[L*roofRear,W*.37,H*.91,H*.96],[L*roofFront,W*.35,H*.95,H]],paint,'roof');g.add(roof);
 for(const z of [-L*.485,L*.485]){const m=new THREE.Mesh(new THREE.BoxGeometry(W*.72,H*.085,L*.035),trim);m.position.set(0,bottom+H*.08,z);m.name='bumper';g.add(m);}
 if(cabin==='truck'){for(const side of [-1,1]){const m=new THREE.Mesh(new THREE.BoxGeometry(W*.07,H*.18,L*.32),paint);m.position.set(side*W*.45,belt+H*.06,-L*.31);g.add(m);}}
 return g;
}
