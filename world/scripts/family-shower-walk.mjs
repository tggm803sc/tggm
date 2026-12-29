/** Existing physical-detail smoke suites now must actually enter the hall
 * shower to claim a shower. Only normal joystick/keyboard input; no setter
 * once the original isolated starting control has been staged. */
import assert from 'node:assert/strict';
export async function walkFamilyShowerTray(page,{touch=true}={}){
 const cdp=touch?await page.context().newCDPSession(page):null;
 const target={x:-7.81,z:2.60},deadline=Date.now()+100000;
 async function frames(n){
  return page.evaluate(n=>new Promise((resolve,reject)=>{
   let count=0,id=0;
   const timer=setTimeout(()=>{cancelAnimationFrame(id);if(count)resolve(count);else reject(Error('No rendered frame for shower walking pulse'));},10000);
   function next(){if(++count>=n){clearTimeout(timer);resolve(count);}else id=requestAnimationFrame(next);}
   id=requestAnimationFrame(next);
  }),n);
 }
 async function pose(){
  await frames(2);
  return page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 }
 try{
  while(Date.now()<deadline){
   const s=await pose(),p=s.player,dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);
   if(gap<=.075&&Math.abs(p.y-.12)<.025){
    assert.ok(s.mode==='foot');return {x:p.x,y:p.y,z:p.z};
   }
   if(touch){
    const angle=s.yaw+s.orbitYaw,strength=Math.max(.14,Math.min(.9,gap*.62)),raw=.18+.82*strength;
    const vx=(-dx*Math.cos(angle)+dz*Math.sin(angle))*raw/gap,vy=-(dx*Math.sin(angle)+dz*Math.cos(angle))*raw/gap;
    const r=await page.locator('.w-stick').boundingBox();assert.ok(r,'No actual gameplay touch stick');
    try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:r.x+r.width/2+r.width*.38*vx,y:r.y+r.height/2+r.width*.38*vy}]});await frames(gap>.85?2:1);}
    finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
   }else{
    assert.ok(Math.abs(dz)<.08,'Normal keyboard route must remain aligned to the entry');
    const key=dx<0?'w':'s';try{await page.keyboard.down(key);await frames(gap>.85?2:1);}finally{await page.keyboard.up(key);}
   }
  }throw Error('Normal movement did not reach grounded family shower tray');
 }finally{if(cdp){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});await cdp.detach().catch(()=>{});}}
}
