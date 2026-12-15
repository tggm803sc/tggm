import * as THREE from 'three';
// Meter-space geographic scene adapter. Flat terrain prototype; no collision or traffic.
export function createGeoScene(world,{attachBuildingGlazing=false}={}){
 const root=new THREE.Group();root.name='geographic-district';
 root.userData.provenance=world.provenance;
 const roadMat=new THREE.MeshStandardMaterial({color:0x35383b,roughness:.94,side:THREE.DoubleSide});
 const markings=[],windows=[],sidewalks=[],curbs=[];
 const sidewalkMat=new THREE.MeshStandardMaterial({color:0xaaa79e,roughness:.95,side:THREE.DoubleSide});
 const curbMat=new THREE.MeshStandardMaterial({color:0xc5c1b8,roughness:.9,side:THREE.DoubleSide});
 const quad=(out,a,b,c,d)=>out.push(...a,...b,...c,...b,...d,...c);
 const markMat=new THREE.MeshStandardMaterial({color:0xe8dfb6,roughness:.8,side:THREE.DoubleSide});
 const windowMat=new THREE.MeshStandardMaterial({color:0x344b60,roughness:.32,metalness:.25,side:THREE.DoubleSide});
 const buildingMat=new THREE.MeshStandardMaterial({color:0xa7a39b,roughness:.85});
 for(const road of world.roads){
 const width=road.lanes*3.5,positions=[],indices=[];
 for(let i=1;i<road.points.length;i++){
 const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],len=Math.hypot(bx-ax,bz-az);if(len<.001)continue;
 const nx=-(bz-az)/len*width/2,nz=(bx-ax)/len*width/2,k=positions.length/3;
 positions.push(ax+nx,.02,az+nz,ax-nx,.02,az-nz,bx+nx,.02,bz+nz,bx-nx,.02,bz-nz);
 indices.push(k,k+1,k+2,k+1,k+3,k+2);
 if(!['motorway','motorway_link','trunk','trunk_link'].includes(road.kind)){
 const px=nx/(width/2),pz=nz/(width/2);
 for(const side of [-1,1]){
 const point=(x,z,d,y)=>[x+px*d*side,y,z+pz*d*side];
 const inner=width/2,outer=inner+1.8;
 quad(sidewalks,point(ax,az,inner,.18),point(ax,az,outer,.18),point(bx,bz,inner,.18),point(bx,bz,outer,.18));
 quad(curbs,point(ax,az,inner,.02),point(ax,az,inner,.18),point(bx,bz,inner,.02),point(bx,bz,inner,.18));
 }
 }
 for(let lane=1;lane<road.lanes;lane++){
 const offset=(lane-road.lanes/2)*3.5,ux=(bx-ax)/len,uz=(bz-az)/len,px=-uz,pz=ux;
 for(let d=2;d+2<len;d+=9){const x=ax+ux*d+px*offset,z=az+uz*d+pz*offset;markings.push(x+px*.07,.035,z+pz*.07,x-px*.07,.035,z-pz*.07,x+ux*2+px*.07,.035,z+uz*2+pz*.07,x-px*.07,.035,z-pz*.07,x+ux*2-px*.07,.035,z+uz*2-pz*.07,x+ux*2+px*.07,.035,z+uz*2+pz*.07);}
 }

 }
 if(!indices.length)continue;
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
 const mesh=new THREE.Mesh(g,roadMat);mesh.name='road:'+road.id;mesh.receiveShadow=true;root.add(mesh);
 }
 for(const b of world.buildings){
 const [ox,oz]=b.rings[0][0];
 const ring=(path,points)=>{points.forEach(([x,z],i)=>i?path.lineTo(x-ox,-(z-oz)):path.moveTo(x-ox,-(z-oz)));path.closePath();return path;};
 const shape=ring(new THREE.Shape(),b.rings[0]);for(const hole of b.rings.slice(1))shape.holes.push(ring(new THREE.Path(),hole));
 const g=new THREE.ExtrudeGeometry(shape,{depth:b.height,bevelEnabled:false});g.rotateX(-Math.PI/2);
 const mesh=new THREE.Mesh(g,buildingMat);mesh.position.set(ox,0,oz);mesh.name='building:'+b.id;mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
 // Decorative glazing on exterior walls, capped to control geometry cost.
 const exterior=b.rings[0], glass=attachBuildingGlazing?[]:windows;let count=0;
 for(let i=1;i<exterior.length;i++){const [ax,az]=exterior[i-1],[bx,bz]=exterior[i],len=Math.hypot(bx-ax,bz-az);if(len<3)continue;const ux=(bx-ax)/len,uz=(bz-az)/len;
 for(let y=1.4;y+1.4<b.height&&count<240;y+=3.2)for(let d=1.5;d+1.2<len&&count<240;d+=3){const x=ax+ux*d,z=az+uz*d;for(const side of [-1,1]){const a=x-uz*.025*side,c=z+ux*.025*side,ex=a+ux*1.2,ez=c+uz*1.2;glass.push(a,y,c,ex,y,ez,a,y+1.4,c,ex,y,ez,ex,y+1.4,ez,a,y+1.4,c);}count++;}
 }
 if(attachBuildingGlazing&&glass.length){
  const facade=detail('glazing:'+b.id,glass,windowMat,mesh);
  facade.position.set(-ox,0,-oz);
 }
 }
 function detail(name,positions,material,parent=root){if(!positions.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.name=name;parent.add(mesh);return mesh;}
 detail('sidewalks',sidewalks,sidewalkMat);detail('curbs',curbs,curbMat);
 detail('road-markings',markings,markMat);detail('facade-glazing',windows,windowMat);
 root.userData.dispose=()=>{root.traverse(o=>o.geometry?.dispose());roadMat.dispose();buildingMat.dispose();markMat.dispose();windowMat.dispose();sidewalkMat.dispose();curbMat.dispose();};
 return root;
}
