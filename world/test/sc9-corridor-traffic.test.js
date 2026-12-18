import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group } from 'three';
import { mountSc9CorridorTraffic, sc9TrafficPose, sc9TrafficLaneLength } from '../src/world/game/sc9-corridor-traffic.js';
import { SC9_ENTRY_X,SC9_EXIT_X,sc9LanePoints } from '../src/world/life/chester-sc9-route.js';

function pathError(p, polygon) {
  return Math.min(...polygon.slice(1).map((b,i)=>{
    const a=polygon[i], dx=b.x-a.x, dz=b.z-a.z;
    const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
  }));
}

test('each car follows the exact checked eastbound or oncoming offset beyond the clean ports', () => {
  for (const dir of [1,-1]) {
    const length=sc9TrafficLaneLength(dir), expected=sc9LanePoints(-dir*2.45);
    const other=sc9LanePoints(dir*2.45);
    assert.ok(length>1000);
    for (let d=0;d<length;d+=3) {
      const p=sc9TrafficPose(dir,d);
      assert.ok(p.x>=SC9_ENTRY_X+24-1e-8 && p.x<=SC9_EXIT_X-47+1e-8);
      assert.ok(pathError(p,expected)<1e-8);
      assert.ok(pathError(p,other)>4.2);
      assert.ok(Math.sign(Math.sin(p.heading))===dir);
      assert.equal(p.y,.06);
    }
  }
  assert.equal(sc9TrafficPose('bad',0),null);
});

test('sedans, pickup and van visibly move, stay grounded, and illuminate at night; low profile limits the fleet', () => {
  const root=new Group(), traffic=mountSc9CorridorTraffic(root,{mobile:true});
  const spawn=traffic.snapshot(), first=spawn[0];
  assert.equal(spawn.length,4);
  assert.equal(root.children[0].children.length,4);
  assert.deepEqual(new Set(spawn.map(x=>x.kind)),new Set(['sedan','pickup','van']));
  traffic.update(.1,{focus:first,hour:23});
  const next=traffic.snapshot()[0], mesh=root.getObjectByName(first.id);
  assert.ok(next.metres>first.metres);
  assert.ok(mesh.visible);
  assert.equal(mesh.userData.chesterFleetLampState.night,true);
  assert.ok(Math.abs(new Box3().setFromObject(mesh).min.y-.06)<.002);
  assert.ok(root.children[0].children.some(x=>!x.visible),'far meshes are culled');
  traffic.update(.1,{focus:first,hour:11});
  assert.equal(mesh.userData.chesterFleetLampState.night,false);
  traffic.setMobile(false);
  traffic.update(.1,{focus:first,hour:12});
  assert.equal(traffic.snapshot().length,6);
  traffic.setMobile(true);
  assert.equal(traffic.snapshot().length,4);
  const retained=root.children[0].children.filter(x=>x.name==='sc9-east-van'||x.name==='sc9-west-pickup');
  assert.ok(retained.every(x=>!x.visible));
});

test('brakes for held/swept same-lane player vehicles but not oncoming and never adds gameplay colliders', () => {
  const own = () => mountSc9CorridorTraffic(new Group());
  const stopped=own(), passing=own(), swept=own();
  const first=stopped.snapshot()[0], ahead=sc9TrafficPose(first.dir,first.metres+8);
  const across={...ahead,x:ahead.x+Math.cos(ahead.heading)*-4.9,z:ahead.z-Math.sin(ahead.heading)*-4.9,
    heading:ahead.heading+Math.PI};
  stopped.update(.16,{focus:first,vehicle:ahead});
  passing.update(.16,{focus:first,vehicle:across});
  swept.update(.16,{focus:first,vehicle:across,previousVehicle:ahead});
  assert.ok(stopped.snapshot()[0].braking);
  assert.ok(!passing.snapshot()[0].braking);
  assert.ok(swept.snapshot()[0].braking);
  for(let i=0;i<40;i++) stopped.update(.16,{focus:first,vehicle:ahead});
  const held=stopped.snapshot()[0];
  assert.ok(held.metres-first.metres<4);
  assert.equal(held.speed,0);
  stopped.update(.16,{focus:first});
  assert.ok(stopped.snapshot()[0].metres>held.metres);
  assert.ok(!Object.hasOwn(stopped,'colliders'));
});

test('cannot wrap from the visible road end or respawn near the player', () => {
  const traffic=mountSc9CorridorTraffic(new Group()), end=sc9TrafficLaneLength(1);
  const leader=()=>traffic.snapshot().find(actor=>actor.id==='sc9-east-sedan');
  for(let t=0;t<600;t++) traffic.update(.16,{focus:sc9TrafficPose(1,end)});
  const atEnd=leader();
  assert.ok(atEnd.visible);
  assert.ok(atEnd.metres>end-.03);
  for(let t=0;t<20;t++) traffic.update(.16,{focus:sc9TrafficPose(1,30)});
  assert.ok(leader().metres>end-.03,'entry still visible, no wrap');
  traffic.update(.16,{focus:sc9TrafficPose(1,end*.50)});
  const after=leader();
  assert.equal(after.metres,0);
  assert.equal(after.visible,false);
});
