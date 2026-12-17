import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { I77_OVERPASSES } from '../src/world/geo/corridor-overpasses.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

const scene = buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
scene.root.updateMatrixWorld(true);
const pavement=[];
scene.root.traverse(node=>{if(node.isMesh && scene.roads.includes(node.material)) pavement.push(node);});
const fixed=scene.colliders.filter(b=>b.tag!=='traffic');
const beamBoxes=scene.root.children.filter(node=>node.name==='i77-guardrail-beam').map(node=>new Box3().setFromObject(node));
const ray=new Raycaster();
const vec=new Vector3();
function hits(objects,x,z,top=1.4,max=2) {
  ray.set(vec.set(x,top,z),new Vector3(0,-1,0));
  ray.far=max;
  return ray.intersectObjects(objects,false);
}
const roadY=(x,z)=>hits(pavement,x,z)[0]?.point.y;
const interpolation=(a,b,t)=>a+(b-a)*t;

function clearance(x,z,heading,id) {
  const after=resolveVehicleFootprint({x,z,heading,speed:8},fixed,{radius:1.15,halfLength:1.3});
  assert.ok(Math.hypot(after.x-x,after.z-z)<1e-4 && after.speed===8, id+' hits static collision');
}
function railGap(beam,x,z) {
  return Math.hypot(Math.max(beam.min.x-x,0,x-beam.max.x),
    Math.max(beam.min.z-z,0,z-beam.max.z));
}
function footpoints(x,z,heading) {
  const sn=Math.sin(heading),cs=Math.cos(heading);
  return [-1.3,0,1.3].flatMap(along=>[-.94,.94].map(side=>[x+sn*along+cs*side,z+cs*along-sn*side]));
}

test('014 outer shoulder pavement and visible guardrails clear all six sampled service-road mouths',()=>{
  const labels=['Richburg Rest Area','Richburg Southbound Rest Area','Rock Hill Fuel & Go'];
  const outer=[-.9,32.9,-.9];
  const edges=[.4,31.6,.4];
  let mouths=0, samples=0;
  for (let m=0;m<labels.length;m++) {
    const route=scene.map.roads.filter(r=>r.label===labels[m]);
    assert.ok(route.length>=5,labels[m]+' road records missing');
    for (const {from,to} of [route[0],route.at(-1)]) {
      const dx=to.x-from.x,dz=to.z-from.z,h=Math.atan2(dx,dz),l=Math.hypot(dx,dz);
      const at=(outer[m]-from.x)/dx;
      assert.ok(at>0 && at<1,labels[m]+' does not cross the outer rail datum');
      const zCross=interpolation(from.z,to.z,at);
      for(const dz of [-2,-1,0,1,2]){
        const yInside=roadY(edges[m]+(m===1?-.2:.2),zCross+dz);
        const yOutside=roadY(edges[m]+(m===1?.85:-.85),zCross+dz);
        assert.ok(Number.isFinite(yInside) && Number.isFinite(yOutside),labels[m]+' shoulder lost paving');
        assert.ok(Math.abs(yInside-yOutside)<=.015,labels[m]+' shoulder height step');
      }
      for (let metres=-5;metres<=5;metres+=.5) {
        const t=at+metres/l,x=interpolation(from.x,to.x,t),z=interpolation(from.z,to.z,t);
        const where=labels[m]+' ramp mouth at z='+z.toFixed(2);
        clearance(x,z,h,where);
        for (const [wx,wz] of footpoints(x,z,h)) {
          assert.ok(Number.isFinite(roadY(wx,wz)),where+' wheel loses visual pavement');
          assert.ok(beamBoxes.every(beam=>railGap(beam,wx,wz)>.20),where+' overlaps a visible rail');
        }
        samples++;
      }
      mouths++;
    }
  }
  assert.equal(mouths,6);
  assert.equal(samples,126);
  console.log('014 PASS: 6 north/south service-road mouths, 126 axle poses, paved shoulders and visible rail clearance.');
});

test('015 bridge render joins are closed and the real six-lane road under both bridges remains clear',()=>{
  assert.equal(I77_OVERPASSES.length,2);
  const lanes=[2.6,6.6,10.6,21.4,25.4,29.4];
  let samples=0,joins=0;
  for (const z of I77_OVERPASSES) {
    const prefix='i77-overpass-'+z;
    const deck=scene.root.getObjectByName(prefix+'-road');
    const structural=scene.root.getObjectByName(prefix+'-span');
    assert.ok(deck?.isMesh && structural?.isMesh);
    const a=deck.geometry.getAttribute('position');
    for (const pivot of [a.getX(2),a.getX(4)]) {
      // Samples on both sides of the shared index seam and near both edges.
      for (const lateral of [-4.4,0,4.4]) {
        const levels=[-.02,-.005,.005,.02].map(d=>hits([deck],pivot+d,z+lateral,9,7)[0]?.point.y);
        assert.ok(levels.every(Number.isFinite),prefix+' has a hole at deck joint x='+pivot);
        assert.ok(Math.max(...levels)-Math.min(...levels)<.01,prefix+' has a height step at deck joint x='+pivot);
      }
      joins++;
    }
    for (const x of lanes) {
      for(let off=-9;off<=9;off+=.5) {
        const zz=z+off,heading=x<16?0:Math.PI;
        const label=prefix+' through lane x='+x+' z='+zz;
        clearance(x,zz,heading,label);
        for(const [wx,wz] of footpoints(x,zz,heading)) {
          const level=roadY(wx,wz);
          assert.ok(Number.isFinite(level) && Math.abs(level-.07)<.008,label+' underpass pavement changed');
        }
        samples++;
      }
      // Use both sides of the real mesh: a ray from below sees the underside,
      // not the bridge top. Leave enough height above the 2.2 m test vehicle.
      const originalSide=structural.material.side;
      try {
        structural.material.side=DoubleSide; // proof query only
        ray.set(new Vector3(x,.07,z),new Vector3(0,1,0));ray.far=9;
        const underside=ray.intersectObject(structural,false)[0]?.point.y;
        assert.ok(Number.isFinite(underside) && underside>4.9,prefix+' insufficient overhead clearance at x='+x);
      } finally { structural.material.side=originalSide; }
    }
  }
  assert.equal(joins,4);
  assert.equal(samples,444);
  console.log('015 PASS: 4 visual deck joints and 444 through-lane poses under 2 bridges; scenic decks are not drivable.');
});

test.after(()=>{for(const place of scene.geoPlaces)place.dispose();});
