import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector4 } from 'three';
import { assignCouchSeats,couchInputFrame,couchPadList,sampleCouchSeat,COUCH_STARTS,COUCH_MARKS } from '../src/world/game/couch-controls.js';
import { couchViewportRects,renderCouchView } from '../src/world/game/couch-viewport.js';

const pad=(index,axes=[0,0,0,0],pressed=[])=>({index,id:'Xbox test',connected:true,mapping:'standard',axes,
  buttons:Array.from({length:17},(_,i)=>({pressed:pressed.includes(i)}))});
const pads=[pad(0),pad(1),pad(2),pad(3)];

test('stable slots accept keyboard plus pads or four separate pads and never silently swap controllers',()=>{
  const keyboards=new Set(['KeyW','ArrowLeft','KeyE']);
  const sources=couchPadList({getGamepads:()=>[pad(3),null,pad(0),{...pad(8),mapping:''},pad(2),pad(1)]});
  assert.deepEqual(sources.map(p=>p.index),[0,1,2,3]);
  assert.equal(assignCouchSeats({count:4,keyboard:true,pads:sources.slice(0,2)}).ok,false);
  assert.equal(assignCouchSeats({count:1,keyboard:false,pads:sources}).ok,false);
  for(const count of [2,3,4]){
    const seatMap=assignCouchSeats({count,keyboard:true,pads:sources});
    assert.equal(seatMap.ok,true);assert.equal(seatMap.seats.length,count);
    assert.equal(seatMap.seats[0].kind,'keyboard');
    assert.deepEqual(seatMap.seats.slice(1).map(s=>s.index),sources.slice(0,count-1).map(p=>p.index));
  }
  const all=assignCouchSeats({count:4,pads:sources}).seats;
  const sample=[pad(0,[1,0,0,0]),pad(1,[0,-1,0,0]),pad(2,[-1,0,0,0],[2]),pad(3,[0,1,1,0])];
  const inputs=all.map(seat=>sampleCouchSeat(seat,sample,keyboards));
  assert.deepEqual(inputs.map(({x,z,act,look})=>[x,z,act,look]),[[1,0,false,0],[0,-1,false,0],[-1,0,true,0],[0,1,false,1]]);
  assert.equal(sampleCouchSeat(all[1],sample.filter(p=>p.index!==1),keyboards).connected,false);
  assert.equal(sampleCouchSeat(all[1],[{...pad(1),id:'different controller'}],keyboards).connected,false);
  const keyboard=assignCouchSeats({count:2,keyboard:true,pads:sources}).seats[0];
  assert.deepEqual(sampleCouchSeat(keyboard,sample,keyboards),{connected:true,x:0,z:-1,look:-1,act:true});
});

test('a neutral frame arms controllers; hidden or disconnected controls stop without repeating X',()=>{
  const seat=assignCouchSeats({count:2,pads}).seats[0];
  let state=couchInputFrame({},sampleCouchSeat(seat,[pad(0,[.55,0,0,0],[2])],new Set()),true);
  assert.equal(state.input.x,0);assert.equal(state.input.act,false);
  state=couchInputFrame(state,sampleCouchSeat(seat,pads,new Set()),true);
  assert.equal(state.armed,true);
  const press=sampleCouchSeat(seat,[pad(0,[.55,0,0,0],[2])],new Set());
  state=couchInputFrame(state,press,true);
  assert.ok(state.input.x>.44&&state.input.x<.47);
  assert.equal(state.input.act,true);
  state=couchInputFrame(state,press,true);
  assert.equal(state.input.act,false);
  state=couchInputFrame(state,press,false);
  assert.equal(state.input.x,0);assert.equal(state.armed,false);
  state=couchInputFrame(state,sampleCouchSeat(seat,[],new Set()),true);
  assert.equal(state.armed,false);
  state=couchInputFrame(state,press,true);
  assert.equal(state.input.x,0);
});

test('2/3/4-player layouts fill every pixel exactly once and render distinct cameras over one scene',()=>{
  const width=15,height=9;
  for(const count of [2,3,4]){
    const frames=couchViewportRects(width,height,count);
    const cells=new Set();
    for(const [x,y,w,h] of frames)for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
      const key=i+':'+j;assert.ok(!cells.has(key));cells.add(key);
    }
    assert.equal(cells.size,width*height);
    let previousVp=[0,0,30,28],previousSc=[1,1,29,25],clipped=false;
    const calls=[];
    const renderer={
      getViewport(out){return out.set(...previousVp);},getScissor(out){return out.set(...previousSc);},getScissorTest(){return clipped;},
      setViewport(...values){previousVp=values[0] instanceof Vector4?values[0].toArray():values;},
      setScissor(...values){previousSc=values[0] instanceof Vector4?values[0].toArray():values;},
      setScissorTest(value){clipped=value;},
      render(scene,camera){calls.push({scene,camera,clipped,rectangle:previousSc.slice()});},
    };
    const world=new Group(),cameras=frames.map((_,i)=>{const camera=new PerspectiveCamera();camera.position.x=i*2;return camera;});
    assert.equal(renderCouchView({renderer,scene:world,cameras,width,height}),true);
    assert.deepEqual(calls.map(call=>call.camera),cameras);
    assert.equal(new Set(calls.map(call=>call.camera.position.x)).size,count);
    assert.deepEqual(calls.map(call=>call.rectangle),frames);
    assert.ok(calls.every(call=>call.clipped&&call.scene===world));
    assert.deepEqual(previousVp,[0,0,30,28]);assert.deepEqual(previousSc,[1,1,29,25]);assert.equal(clipped,false);
  }
});

test('exact Couch Crew marks stand on real published Chester foot surfaces and stay out of walls',async()=>{
  const {buildNeighbourhood}=await import('../src/world/game/chester.js');
  const {buildSurfaceIndex,groundAt,stepFoot}=await import('../src/world/game/foot-physics.js');
  const {installDom}=await import('./fixtures/headless-dom.js');
  const dom=installDom();
  try{
    const world=buildNeighbourhood({settings:{mobile:true,detail:'low',dynamicLights:0},includeStackhouse:false});
    const surfaces=buildSurfaceIndex(world.grounds);
    for(const {x,z} of [...COUCH_STARTS,...COUCH_MARKS]){
      const ground=groundAt(surfaces,x,z);assert.ok(ground);
      const foot=stepFoot({x,z,y:ground.top,grounded:true},{dirX:0,dirZ:0,speed:0},{surfaces,colliders:world.colliders,floorY:0});
      assert.equal(foot.grounded,true);assert.equal(foot.depenetrated,false);
    }
    world.geo?.dispose?.();
  }finally{dom.restore();}
});
