import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { mountStudioVehicleRemote } from '../game-studio/src/beta-vehicle-remote.js';

function fixture(){
  const doc={hidden:false,createElement(tag){
    return {tag,children:[],append(...children){this.children.push(...children);},setAttribute(){}};
  }};
  return {doc,root:{ownerDocument:doc,children:[],append(x){this.children.push(x);}}};
}
const frame={x:1,z:2,heading:3,speed:0};

test('public Studio page never mounts a truck controller',()=>{
  const {root}=fixture();
  mountStudioVehicleRemote(root,{location:{href:'https://example.com/'},client:{}});
  assert.equal(root.children.length,0);
});

test('private Studio remote requires active truck handoff, sends bounded driving, revokes on feed loss',async()=>{
  const {root}=fixture();
  let readout=null,starts=0,stops=0,cancels=0,publishes=0;
  let directions=[];
  const client={
    async start(){starts++;return {code:'0123456789abcdef0123'};},
    async poll(){return true;},
    async publish(value){assert.deepEqual(value,frame);publishes++;return true;},
    sample(){return {direction:'northwest'};},
    async stop(){stops++;},
  };
  const remote=mountStudioVehicleRemote(root,{location:{href:'http://127.0.0.1:41858/'},client,
    read:()=>readout,drive:key=>directions.push(key),cancelInput:()=>cancels++});
  const [start,,status,code]=root.children[0].children.slice(-4);
  try{
    await start.onclick();
    assert.equal(starts,0);
    assert.match(status.textContent,/disposable truck/);
    readout=frame;
    await start.onclick();
    assert.equal(starts,1);
    assert.equal(code.textContent,'0123456789abcdef0123');
    for(let i=0;i<20&&!directions.length;i++)await wait(35);
    assert.ok(publishes>0);
    assert.deepEqual(new Set(directions),new Set(['wa']));
    readout=null;
    for(let i=0;i<20&&!stops;i++)await wait(35);
    assert.equal(stops,1);
    assert.equal(cancels,1);
    assert.equal(code.textContent,'');
    directions=[];
    readout=frame;
    await wait(175);
    assert.deepEqual(directions,[]);
  }finally{await remote.stop();}
});
