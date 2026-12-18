import * as THREE from 'three';
import {ACTIVE_FIT_RACES} from '../life/active-fit-races.js';

function aidStation(group,course,heading,base){
  // Two shared draw batches: water table/crates and two hand-raised spectators.
  // All fixtures are past the shoulder of the race line; no walk colliders.
  const boxes=[], people=[];
  const local=(side,run)=>({x:course.start.x+side*Math.cos(heading)+run*Math.sin(heading),
    z:course.start.z-side*Math.sin(heading)+run*Math.cos(heading)});
  const freeze=(list,side,run,y,size,hex,rot=0)=>list.push({point:local(side,run),y:base+y,size,hex,rot});
  freeze(boxes,2.05,0,.69,[.64,.12,1.25],'#28706a');
  for(const side of [1.81,2.29])for(const run of [-.51,.51])
    freeze(boxes,side,run,.32,[.055,.64,.055],'#314348');
  for(const run of [-.36,0,.36])freeze(boxes,2.05,run,.82,[.2,.17,.25],'#81cff1');
  for(const [run,coat,skin] of [[-1.65,'#9e5c65','#b98562'],[1.65,'#5b76aa','#895d42']]){
    const side=2.24;
    freeze(people,side,run,1.47,[.21,.22,.21],skin);
    freeze(boxes,side,run,1.05,[.29,.49,.32],coat);
    for(const sign of [-1,1]){
      freeze(boxes,side,run+sign*.095,.37,[.15,.75,.11],'#27333e');
      freeze(boxes,side+.04,run+sign*.23,1.30,[.13,.46,.12],coat,sign*.7);
    }
  }
  for(const [rows,geometry,name] of [[boxes,new THREE.BoxGeometry(1,1,1),'active-fit-aid-station'],
    [people,new THREE.SphereGeometry(.5,6,4),'active-fit-spectator-heads']]){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.85}),rows.length);
    mesh.name=name;
    const pose=new THREE.Object3D();
    const color=new THREE.Color();
    for(const [i,row] of rows.entries()){
      pose.position.set(row.point.x,row.y,row.point.z);pose.rotation.set(row.rot,heading,0);
      pose.scale.set(...row.size);pose.updateMatrix();
      mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,color.set(row.hex));
    }
    group.add(mesh);
  }
}

/** Static course paint and registration gate. Return surfaces so the caller
 * can append the Catawba trail deck before the existing foot surface index. */
export function mountActiveFitCourse(root, sceneId){
  const rows=ACTIVE_FIT_RACES.filter(course=>course.sceneId===sceneId);
  const grounds=[];
  if(!rows.length||!root?.add)return {grounds,group:null};
  const group=new THREE.Group();
  group.name='active-fit-course-markers';
  const marks=new THREE.MeshBasicMaterial({color:'#e7d665'});
  const trail=new THREE.MeshStandardMaterial({color:'#a19875',roughness:.99});
  for(const course of rows){
    const material=course.sport==='cycle'?new THREE.MeshBasicMaterial({color:'#7ed7cb'}):marks;
    const rock=course.id==='catawba-half';
    const stripes=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      material,course.segments.length);
    const dummy=new THREE.Object3D();
    course.segments.forEach(({from,to,length},i)=>{
      const x=(from.x+to.x)/2,z=(from.z+to.z)/2, heading=Math.atan2(to.x-from.x,to.z-from.z);
      dummy.position.set(x,rock ? .12 : .155,z);
      dummy.rotation.y=heading;
      dummy.scale.set(.075,1,length);
      dummy.updateMatrix();stripes.setMatrixAt(i,dummy.matrix);
      if(!rock)return;
      const width=2.8, halfX=(Math.abs(to.x-from.x)+width)/2, halfZ=(Math.abs(to.z-from.z)+width)/2;
      const deck=new THREE.Mesh(new THREE.BoxGeometry(width,.075,length+width),trail);
      deck.position.set(x,.051,z);deck.rotation.y=heading;
      deck.name='active-fit-catawba-training-deck';group.add(deck);
      grounds.push({minX:x-halfX,maxX:x+halfX,minZ:z-halfZ,maxZ:z+halfZ,top:.0885,y:.0885,tag:'active-fit-training-trail'});
    });
    group.add(stripes);
    const start=new THREE.Mesh(new THREE.BoxGeometry(2.5,.045,.28),material);
    start.position.set(course.start.x,rock ? .12 : .155,course.start.z);
    const seg=course.segments[0];
    start.rotation.y=Math.atan2(seg.to.x-seg.from.x,seg.to.z-seg.from.z);
    start.name='active-fit-start-'+course.id;
    group.add(start);
    aidStation(group,course,start.rotation.y,rock ? .0885 : .12);
  }
  root.add(group);
  return {group,grounds};
}
