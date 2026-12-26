import test from 'node:test';
import assert from 'node:assert/strict';
import {newsPresenterPose,paintNewsPresenter} from '../src/world/game/tv-news-presenter.js';
import {tvProgramAt} from '../src/world/game/home-tv-program.js';
test('silent illustrated motion is deterministic, bounded and reacts to original caption text',()=>{
 const caption=tvProgramAt(4,{day:3,hour:10}).dialogue;
 const poses=Array.from({length:120},(_,f)=>newsPresenterPose(f,caption));
 assert.deepEqual(poses,Array.from({length:120},(_,f)=>newsPresenterPose(f,caption)));
 assert.ok(poses.some(p=>p.blink));assert.ok(poses.some(p=>p.mouth===1));assert.ok(poses.some(p=>p.mouth===0));
 assert.ok(poses.every(p=>Math.abs(p.nod)<=.011&&Math.abs(p.shift)<=.008&&p.mouth>=0&&p.mouth<=1));
 assert.deepEqual(newsPresenterPose(0,caption),newsPresenterPose(0,caption));
 assert.equal(newsPresenterPose(9,'   ').mouth,0);
 assert.notEqual(newsPresenterPose(6,'aaa').mouth,newsPresenterPose(6,'bbb').mouth);
});
test('presenter paints using a single existing canvas and restores transform stack',()=>{
 let stack=0,draws=0;
 const proxy=new Proxy({},{
  get(_,key){
    if(key==='save')return ()=>{stack++};
    if(key==='restore')return ()=>{stack--};
    if(key==='createLinearGradient')return ()=>({addColorStop(){}});
    return ()=>{draws++};
  },set(){return true}
 });
 paintNewsPresenter(proxy,160,90,35,tvProgramAt(4,{day:3,hour:10}));
 assert.equal(stack,0);assert.ok(draws>40&&draws<260,'bounded draw operation count');
});
