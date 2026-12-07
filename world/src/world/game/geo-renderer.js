import * as THREE from 'three';
// Meter-space geographic scene adapter. Flat terrain prototype; no collision or traffic.
export function createGeoScene(world){
 const root=new THREE.Group();root.name='geographic-district';
 root.userData.provenance=world.provenance;
 const roadMat=new THREE.MeshStandardMaterial({color:0x35383b,roughness:.94,side:THREE.DoubleSide});
 const buildingMat=new THREE.MeshStandardMaterial({color:0xa7a39b,roughness:.85});
 for(const road of world.roads){
 const width=road.lanes*3.5,positions=[],indices=[];
 for(let i=1;i<road.points.length;i++){
 const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],len=Math.hypot(bx-ax,bz-az);if(len<.001)continue;
 const nx=-(bz-az)/len*width/2,nz=(bx-ax)/len*width/2,k=positions.length/3;
 positions.push(ax+nx,.02,az+nz,ax-nx,.02,az-nz,bx+nx,.02,bz+nz,bx-nx,.02,bz-nz);
 indices.push(k,k+2,k+1,k+1,k+2,k+3);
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
 }
 root.userData.dispose=()=>{root.traverse(o=>o.geometry?.dispose());roadMat.dispose();buildingMat.dispose();};
 return root;
}
