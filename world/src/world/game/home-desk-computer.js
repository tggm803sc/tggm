/** Original scene-local fictional Notes on existing bedroom desk panels. No OS, network, files, saved notes or audio. */
import { CanvasTexture,SRGBColorSpace,LinearFilter } from 'three';
export const HOME_DESK_SCREENS=Object.freeze(['family-desk-monitor-left','family-desk-monitor-right']);
export const HOME_DESK_REACH=Object.freeze({
 power:Object.freeze({x:-4.48,z:-5.05}),notes:Object.freeze({x:-3.88,z:-5.05}),radius:.27,
});
const within=(p,a,r)=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&Math.hypot(p.x-a.x,p.z-a.z)<=r;
export function deskWithinRange(p){
 return Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&p.x>=-5.05&&p.x<=-3.38&&p.z>=-5.34&&p.z<=-4.08;
}
export function deskInteractionAt(p,state){
 if(within(p,HOME_DESK_REACH.power,HOME_DESK_REACH.radius))return {kind:'desk-power',prompt:'Press E to switch '+(state.powered?'off':'on')+' the desk computer'};
 if(within(p,HOME_DESK_REACH.notes,HOME_DESK_REACH.radius)&&state.powered){
  if(state.app==='home')return {kind:'desk-notes',prompt:'Press E to open TGG Notes'};
  return {kind:'desk-check',prompt:'Press E to '+(state.checked?'uncheck':'check')+' the demo plan item'};
 }
 return null;
}
export function applyDeskCommand(state,kind){
 if(kind==='desk-power')return state.powered?{powered:false,app:'off',checked:false}:{powered:true,app:'home',checked:false};
 if(!state.powered)return null;
 if(kind==='desk-notes'&&state.app==='home')return {...state,app:'notes'};
 if(kind==='desk-check'&&state.app==='notes')return {...state,checked:!state.checked};
 return null;
}
const off=()=>({powered:false,app:'off',checked:false});
function paint(c,w,h,state,index){
 c.globalAlpha=1;c.lineWidth=1;c.fillStyle='#0c141a';c.fillRect(0,0,w,h);
 if(!state.powered){c.fillStyle='#162027';c.fillRect(0,h-3,w,3);return;}
 const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#162b3a');g.addColorStop(1,'#0f1821');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.fillStyle='#263847';c.fillRect(0,0,w,24);c.fillStyle='#efd29b';c.font='bold 14px sans-serif';c.fillText('TGG DESK',11,16);
 c.fillStyle='#93aeaf';c.font='10px sans-serif';c.fillText('LOCAL',w-46,16);
 c.fillStyle='#dce8e7';c.font='bold 15px sans-serif';
 if(state.app==='home'){
  c.fillText(index?'Studio workspace':'Welcome, Jordan',12,48);
  c.fillStyle='#384d53';c.fillRect(12,58,w-24,46);
  c.fillStyle='#e5c688';c.fillRect(20,65,27,28);
  c.fillStyle='#eef0e8';c.font='bold 14px sans-serif';c.fillText('TGG Notes',57,78);
  c.font='11px sans-serif';c.fillText('Open at right monitor',57,92);
 }else{
  c.fillText(index?'Checklist progress':'TGG Notes',12,48);
  c.fillStyle='#243c48';c.fillRect(12,58,w-24,55);
  c.strokeStyle='#d5bb84';c.strokeRect(21,72,17,17);
  if(state.checked){c.fillStyle='#75b69c';c.fillRect(23,74,13,13);c.strokeStyle='#102e25';c.lineWidth=2;c.beginPath();c.moveTo(25,80);c.lineTo(28,84);c.lineTo(34,76);c.stroke();}
  c.fillStyle='#f0eadf';c.font='bold 13px sans-serif';c.fillText('Prepare demo plan',47,84);
  c.font='11px sans-serif';c.fillText(state.checked?'Complete · 1 / 1':'Pending · 0 / 1',47,101);
 }
 c.fillStyle='#b7c8c4';c.font='10px sans-serif';c.fillText('Fictional · session only',12,h-10);
}
export function createHomeDeskComputer(root,{canvasFactory=()=>typeof document!=='undefined'?document.createElement('canvas'):null}={}){
 const screens=HOME_DESK_SCREENS.map(name=>root?.getObjectByName(name));
 if(screens.some(s=>!s?.isMesh||!s.material?.color))return null;
 let state=off(),paintCount=0;
 const surfaces=HOME_DESK_SCREENS.map((name,index)=>{
  const canvas=canvasFactory();if(!canvas)return null;
  canvas.width=256;canvas.height=144;if(canvas.dataset)canvas.dataset.tggDeskScreen=name;
  const ctx=canvas.getContext('2d');if(!ctx||typeof ctx.createLinearGradient!=='function')return null;
  const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=LinearFilter;
  return {ctx,texture,index,canvas};
 });
 if(surfaces.some(s=>!s)){surfaces.forEach(s=>s?.texture.dispose());return null;}
 surfaces.forEach((s,i)=>{screens[i].material.map=s.texture;screens[i].material.color.set('#ffffff');screens[i].material.needsUpdate=true;});
 function draw(){for(const {ctx,texture,index,canvas} of surfaces){paint(ctx,canvas.width,canvas.height,state,index);texture.needsUpdate=true;}paintCount++;}
 draw();
 return {
  interaction:p=>deskInteractionAt(p,state),
  act(action){const next=applyDeskCommand(state,action?.kind);if(!next)return false;state=next;draw();return true;},
  update(p){if(state.powered&&!deskWithinRange(p)){state=off();draw();}},
  reset(){if(state.powered){state=off();draw();}},
  snapshot:()=>({...state,paintCount,screenNames:[...HOME_DESK_SCREENS],size:[256,144]})
 };
}
