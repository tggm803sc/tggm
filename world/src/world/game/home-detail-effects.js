import * as THREE from 'three';
import {HOME_TV_CHANNELS,tvProgramAt,tvGuide} from './home-tv-program.js';
export {HOME_TV_CHANNELS} from './home-tv-program.js';

const fixtures=rows=>Object.freeze(rows.map(row=>Object.freeze(row)));
export const CHESTER_BATH_FIXTURES=fixtures([
  {id:'chester-sink',kind:'sink',x:-5.6,z:1.83,sourceX:-5.6,sourceY:1.17,sourceZ:1.12,endY:.963,spread:.019},
  {id:'chester-shower',kind:'shower',x:-6.72,z:2.43,sourceX:-7.81,sourceY:1.88,sourceZ:2.55,endY:.135,spread:.23},
  {id:'chester-ensuite-sink',kind:'sink',x:6.2,z:-8.89,sourceX:6.2,sourceY:1.02,sourceZ:-9.57,endY:.853,spread:.022},
  {id:'chester-ensuite-shower',kind:'shower',x:6.59,z:-8.64,sourceX:7.79,sourceY:2.12,sourceZ:-9.57,endY:.095,spread:.19},
]);
export const APARTMENT_BATH_FIXTURES=fixtures([
  {id:'2b-sink',kind:'sink',x:8.38,z:.54,sourceX:8.7,sourceY:1.10,sourceZ:1.14,endY:.965,spread:.022},
  {id:'2b-shower',kind:'shower',x:8.60,z:.38,sourceX:10.24,sourceY:1.79,sourceZ:.49,endY:.155,spread:.16},
]);

export const CHESTER_BED_REST=Object.freeze({
  id:'chester-bed-rest',label:'bed',kind:'sleep',x:-6,z:-5.3,y:.766,heading:0,
  approachX:-6,approachZ:-3.71,colliderTag:'bed',
});
export const BATH_CONTROL_REACH=.30;
export const APARTMENT_TV=Object.freeze({x:7.14,z:3.94,radius:.32,name:'apartment-television-screen'});
export const CHESTER_TV_SCREEN='family-television-screen';

export function bathControlAt(fixtures,player,{zOffset=0,clear=()=>true}={}){
  if (!Number.isFinite(player?.x)||!Number.isFinite(player?.z)) return null;
  let hit=null,dist=BATH_CONTROL_REACH;
  for(const point of fixtures){
    const d=Math.hypot(player.x-point.x,player.z-point.z-zOffset);
    if(d<=dist&&clear(point)){dist=d;hit=point;}
  }
  return hit;
}
export function duvetMotion(amount,standing,reduced=false){
  const p=THREE.MathUtils.clamp(Number(amount)||0,0,1);
  if (p===0)return {tuck:0,cover:0};
  if(reduced)return {tuck:.54,cover:1};
  const ease=n=>{const k=THREE.MathUtils.clamp(n,0,1);return k*k*(3-2*k);};
  if(standing)return {tuck:p>.72 ? .54+.46*ease((1-p)/.28) : ease(p/.72),cover:ease((p-.79)/.21)};
  return {tuck:p<.49 ? ease(p/.49) : 1-.46*ease((p-.58)/.42),cover:ease((p-.59)/.41)};
}

// Each shot is drawn locally; no remote movie, media account, or borrowed music.
export function homeTvFrame(frame,channel=null,programClock={}){
  const t=Math.max(0,frame)/12,shot=Number.isInteger(channel)&&channel>=0&&channel<HOME_TV_CHANNELS.length?channel:Math.floor(t/4)%HOME_TV_CHANNELS.length,age=t%4;
  return {shot,age,beat:Math.abs(Math.sin(t*Math.PI*1.91)),title:HOME_TV_CHANNELS[shot],program:tvProgramAt(shot,programClock)};
}

/** One edge per held direction; simultaneous directions cancel. Sampling is independent of UI acceptance. */
export function createHomeTvPadDial(){
  let left=false,right=false;
  return (nextLeft,nextRight,{accept=false}={})=>{
    const step=nextLeft&&!left&&!nextRight?-1:nextRight&&!right&&!nextLeft?1:0;
    left=Boolean(nextLeft);right=Boolean(nextRight);
    return accept?step:0;
  };
}

function paintTv(ctx,w,h,frame,channel=null,programClock={}){
  const {shot,age,beat,title,program}=homeTvFrame(frame,channel,programClock);
  const grad=ctx.createLinearGradient(0,0,w,h);
  grad.addColorStop(0,['#111d3e','#691744','#113d3c','#281927','#17334b','#12432e'][shot]);
  grad.addColorStop(1,['#622a4d','#17142a','#270f2d','#b45c42','#101925','#142133'][shot]);
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#e8ae5c';ctx.globalAlpha=.32;
  if(shot===0){
    const x=w*.74,y=h*.48,r=w*.065*(.9+beat*.2);
    for(let ring=1;ring<=4;ring++){
      ctx.beginPath();ctx.ellipse(x,y,r*ring*.42,r*ring*.42,0,0,Math.PI*2);ctx.strokeStyle='#ffd499';ctx.stroke();
    }
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(age*5)*r*1.7,y+Math.sin(age*5)*r*1.7);ctx.stroke();
    for(let i=0;i<10;i++){const bar=(.04+.20*Math.abs(Math.sin(i+age*3)))*h;ctx.fillRect(w*.06+i*w*.03,h*.59-bar,w*.018,bar);}
  } else if(shot===1){
    for(let i=0;i<7;i++){
      const tx=w*(i+2)/10;ctx.beginPath();ctx.moveTo(tx,0);
      ctx.lineTo(tx-w*.10+w*.05*Math.sin(age*2+i),h*.73);
      ctx.lineTo(tx+w*.15+w*.05*Math.sin(age*2+i),h*.73);ctx.fill();
    }
    ctx.globalAlpha=.93;ctx.fillStyle='#151627';
    for(let i=0;i<24;i++){const x=i*w/23,y=h*(.63+.06*Math.sin(i*2.14+age*3));ctx.beginPath();ctx.arc(x,y,w*.015,0,Math.PI*2);ctx.fill();ctx.fillRect(x-w*.015,y,w*.03,h*.2);}
  }else if(shot===2){
    for(let i=0;i<30;i++){
      const bar=(.04+.17*beat)*h*Math.abs(Math.sin(i*1.73+age*3));
      ctx.fillRect(w*.05+i*w*.03,h*.46-bar*.5,w*.013,bar);
    }
  }else if(shot===3){
    // Original animated movie poster scene: moving road lines, skyline and sun.
    ctx.globalAlpha=1;ctx.fillStyle='#f1ba79';ctx.beginPath();
    ctx.arc(w*(.68+.05*Math.sin(age)),h*.31,h*.15,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#382335';
    for(let i=0;i<8;i++){const tall=(.08+.13*Math.abs(Math.sin(i*1.7+program.gameMinute*.05)))*h;ctx.fillRect(i*w*.14,h*.45-tall,w*.12,tall);}
    ctx.beginPath();ctx.moveTo(w*.4,h*.43);ctx.lineTo(w*.60,h*.43);ctx.lineTo(w*.93,h*.75);ctx.lineTo(w*.07,h*.75);ctx.closePath();ctx.fillStyle='#1a1c28';ctx.fill();
    ctx.fillStyle='#e8be77';
    for(let i=0;i<4;i++){const p=(i/4+age*.32)%1;ctx.fillRect(w*.50-p*w*.025,h*.44+p*h*.30,w*.01+p*w*.04,h*.012+p*h*.024);}
    ctx.fillStyle='#0e1926';ctx.fillRect(w*.18+Math.sin(age)*w*.025,h*.56,w*.18,h*.10);
    // Two original silhouetted actors in the fictional movie scene.
    for(let i=0;i<2;i++){const x=w*(.17+i*.12)+Math.sin(age+i)*w*.017,y=h*.46+Math.sin(age*3+i)*h*.018;
      ctx.fillStyle=i?'#a97b69':'#d1a27a';ctx.beginPath();ctx.arc(x,y,h*.046,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#1e2634';ctx.fillRect(x-w*.035,y+h*.044,w*.07,h*.16);ctx.fillStyle='#3b2532';ctx.fillRect(x-w*.011,y+h*.020,w*.022,h*(.006+.010*beat));}
  }else if(shot===4){
    // Fictional local newsroom graphics; no external headline feed.
    ctx.globalAlpha=1;ctx.fillStyle='#28557a';ctx.fillRect(w*.04,h*.20,w*.92,h*.45);
    for(let i=0;i<7;i++){ctx.fillStyle=i%2?'#36698a':'#234a67';ctx.fillRect(w*(.06+i*.13),h*.22,w*.11,h*.30);}
    ctx.fillStyle='#d2a67a';ctx.beginPath();ctx.arc(w*.72,h*.33,h*.075,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#151e33';ctx.fillRect(w*.62,h*.41,w*.20,h*.15);
    // Animated anchor mouth and guest head; visual fictional talk, not recorded footage.
    ctx.fillStyle='#583b3f';ctx.fillRect(w*.702,h*.355,w*.037,h*(.008+.019*beat));
    ctx.fillStyle='#ad826e';ctx.beginPath();ctx.arc(w*.50,h*(.33+.01*Math.sin(age*3)),h*.062,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#593440';ctx.fillRect(w*.435,h*.40,w*.13,h*.16);ctx.fillStyle='#492e3b';ctx.fillRect(w*.488,h*.35,w*.025,h*(.008+.013*Math.abs(Math.sin(age*5))));
    ctx.fillStyle='#e9bd6e';ctx.fillRect(w*.10,h*.55,w*.80,h*.07);
    ctx.fillStyle='#b6def1';ctx.font='700 '+Math.round(w*.055)+'px sans-serif';ctx.fillText('LOCAL BULLETIN',w*.08,h*.31,w*.43);
  }else{
    // Toy fictional basketball broadcast with court, moving markers and game-clock score.
    ctx.globalAlpha=1;ctx.fillStyle='#c18855';ctx.fillRect(w*.08,h*.20,w*.84,h*.45);
    ctx.strokeStyle='#f6dfc0';ctx.strokeRect(w*.11,h*.23,w*.78,h*.39);
    ctx.beginPath();ctx.moveTo(w*.5,h*.23);ctx.lineTo(w*.5,h*.62);ctx.stroke();
    ctx.beginPath();ctx.ellipse(w*.5,h*.42,w*.10,h*.10,0,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<6;i++){ctx.fillStyle=i<3?'#215c95':'#902f43';ctx.beginPath();ctx.arc(w*(.2+i*.12+.025*Math.sin(age*2+i)),h*(.35+.16*Math.abs(Math.sin(i+age))),h*.026,0,Math.PI*2);ctx.fill();}
    const {homeScore,awayScore,quarter}=program.score;
    ctx.fillStyle='#0a1420';ctx.fillRect(w*.27,h*.24,w*.46,h*.14);
    ctx.fillStyle='#fcf1d5';ctx.font='700 '+Math.round(w*.065)+'px sans-serif';ctx.fillText(homeScore+' : '+awayScore+'  Q'+quarter,w*.31,h*.34,w*.39);
  }
  ctx.globalAlpha=1;ctx.fillStyle='#080916';ctx.fillRect(0,h*.70,w,h*.30);
  ctx.fillStyle='#ffe4ba';ctx.font='700 '+Math.round(w*.067)+'px sans-serif';ctx.fillText(title,w*.03,h*.96,w*.69);
  ctx.font='600 '+Math.round(w*.045)+'px sans-serif';ctx.fillText(program.program,w*.03,h*.81,w*.94);
  ctx.fillStyle='#fcac9c';ctx.font='600 '+Math.round(w*.042)+'px sans-serif';ctx.fillText('CH '+(shot+1)+' · FICTIONAL',w*.03,h*.14,w*.70);
  ctx.fillText(program.clock,w*.77,h*.96,w*.20);
}

const cylinder=new THREE.Object3D();
const tempColor=new THREE.Color();
function waterEffect(point,offset,low){
  const shower=point.kind==='shower';
  const group=new THREE.Group();group.name='home-water-'+point.id;group.position.set(point.sourceX,point.sourceY,point.sourceZ+offset);
  const drops=shower?(low?12:24):(low?5:8);
  const steamCount=shower?(low?3:6):0;
  const water=new THREE.InstancedMesh(new THREE.CylinderGeometry(shower?.009:.012,shower?.005:.008,1,5),
    new THREE.MeshBasicMaterial({color:'#8fdef7',transparent:true,opacity:.68,depthWrite:false}),drops);
  water.name='home-water-stream';water.frustumCulled=false;
  group.add(water);
  let steam=null;
  if(steamCount){
    steam=new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),
      new THREE.MeshBasicMaterial({color:'#cfe8ef',transparent:true,opacity:.19,depthWrite:false}),steamCount);
    steam.name='home-shower-steam';steam.frustumCulled=false;group.add(steam);
  }
  const fall=point.sourceY-point.endY;
  function update(t){
    for(let i=0;i<drops;i++){
      const p=(t*(shower?1.52:4.3)+i*.618) % 1;
      const a=i*2.39996323;
      const r=point.spread*(shower ? .38+p*.62 : .35)*((i%5)/5+.1);
      cylinder.rotation.set(shower?.11*Math.cos(a):0,0,shower?.11*Math.sin(a):0);
      cylinder.position.set(Math.cos(a)*r,-p*fall,Math.sin(a)*r);
      cylinder.scale.set(1,shower?.09+.10*p:.065,1);
      cylinder.updateMatrix();water.setMatrixAt(i,cylinder.matrix);
    }
    water.instanceMatrix.needsUpdate=true;
    if(steam){
      for(let i=0;i<steamCount;i++){
        const p=(t*.67+i*.39)%1, a=i*2.39996323;
        cylinder.rotation.set(0,0,0);cylinder.position.set(Math.cos(a+p)*(.12+p*.06),-fall*.83+p*.91,Math.sin(a+p)*(.13+p*.10));
        cylinder.scale.setScalar(.045+p*.13);
        cylinder.updateMatrix();steam.setMatrixAt(i,cylinder.matrix);
      }
      steam.instanceMatrix.needsUpdate=true;
    }
  }
  update(0);
  return {group,drops,steamCount,update,dispose(){
    water.dispose?.();steam?.dispose?.();
    for(const node of group.children){node.geometry.dispose();node.material.dispose();}
    group.removeFromParent();
  }};
}

export function createHomeDetailEffects({canvasFactory=()=>typeof document!=='undefined'?document.createElement('canvas'):null}={}){
  let tv=null,water=null,duvet=null;
  function stopTv(){
    if(!tv)return;
    tv.material.map=tv.previousMap;
    tv.material.color.copy(tv.previousColor);
    tv.material.toneMapped=tv.previousToneMapped;
    tv.material.needsUpdate=true;
    tv.texture.dispose();tv=null;
  }
  function powerTv(root,name,{low=false,reduced=false,programClock={}}={}){
    if(tv?.name===name){stopTv();return false;}
    if(tv)stopTv();
    const panel=root?.getObjectByName(name),material=panel?.material;
    const canvas=material?.color&&canvasFactory();
    if(!canvas)return false;
    canvas.width=low?160:256;canvas.height=low?90:144;
    const ctx=canvas.getContext('2d');if(!ctx||typeof ctx.createLinearGradient!=='function')return false;
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
    tv={name,material,texture,previousMap:material.map,previousColor:material.color.clone(),previousToneMapped:material.toneMapped,canvas,ctx,
      seconds:0,frame:0,reduced,channel:null,programClock,paintCount:1};
    tv.programRevision=homeTvFrame(0,tv.channel,programClock).program.revision;
    paintTv(ctx,canvas.width,canvas.height,0,tv.channel,tv.programClock);
    material.map=texture;material.color.copy(tempColor.set('#ffffff'));material.toneMapped=false;
    material.needsUpdate=true;
    return true;
  }
  function changeTvChannel(name,direction){
    if(!tv||tv.name!==name||![-1,1].includes(direction))return false;
    const current=homeTvFrame(tv.frame,tv.channel,tv.programClock).shot;
    tv.channel=(current+direction+HOME_TV_CHANNELS.length)%HOME_TV_CHANNELS.length;
    tv.frame=0;tv.seconds=0;
    tv.programRevision=homeTvFrame(0,tv.channel,tv.programClock).program.revision;
    paintTv(tv.ctx,tv.canvas.width,tv.canvas.height,0,tv.channel,tv.programClock);
    tv.paintCount++;tv.texture.needsUpdate=true;
    return true;
  }
  function stopWater(){if(water){water.fx.dispose();water=null;}}
  function powerWater(root,point,{low=false,reduced=false,zOffset=0}={}){
    if(water?.point.id===point.id){stopWater();return false;}
    stopWater();
    if(!root?.isObject3D)return false;
    const fx=waterEffect(point,zOffset,low||reduced);
    root.add(fx.group);
    water={point,zOffset,fx,elapsed:0,reduced,credited:false,max:reduced?1.2:point.kind==='shower'?12:8};
    return true;
  }
  function restoreDuvet(){
    if(!duvet)return;
    duvet.mesh.position.copy(duvet.position);duvet.mesh.rotation.copy(duvet.rotation);duvet.mesh.scale.copy(duvet.scale);
    duvet=null;
  }
  function fitDuvet(root,bedId,amount,{standing=false,reduced=false}={}){
    const name=bedId==='chester-bed-rest'?'bed-duvet':bedId==='2b-bed-rest'?'apartment-bed-duvet':null;
    if(!name){restoreDuvet();return;}
    if(duvet?.bedId!==bedId){
      restoreDuvet();
      const mesh=root?.getObjectByName(name);
      if(!mesh?.isMesh)return;
      duvet={bedId,mesh,position:mesh.position.clone(),rotation:mesh.rotation.clone(),scale:mesh.scale.clone(),tuck:0,
        foot:bedId==='chester-bed-rest'?1:-1};
    }
    const {tuck,cover}=duvetMotion(amount,standing,reduced);
    duvet.tuck=tuck;
    duvet.mesh.scale.z=duvet.scale.z*(1-.61*tuck);
    duvet.mesh.position.z=duvet.position.z+duvet.foot*.48*tuck;
    duvet.mesh.position.y=duvet.position.y+.054*tuck+cover*(duvet.foot>0?.115:.147);
    duvet.mesh.rotation.x=duvet.rotation.x-.10*duvet.foot*tuck*(1-cover);
  }
  function update(delta,player,{blocked=false,programClock}={}){
    const dt=Math.min(.25,Math.max(0,Number(delta)||0));
    if(tv&&!blocked){
      if(programClock)tv.programClock=programClock;
      if(!tv.reduced)tv.seconds+=dt;
      const frame=tv.reduced?0:Math.floor(tv.seconds*12);
      const revision=homeTvFrame(frame,tv.channel,tv.programClock).program.revision;
      // Render no more than existing 12fps; reduced-motion draws only on program/time changes or tuning.
      if(frame!==tv.frame||(tv.reduced&&revision!==tv.programRevision)){tv.frame=frame;tv.programRevision=revision;
        paintTv(tv.ctx,tv.canvas.width,tv.canvas.height,frame,tv.channel,tv.programClock);tv.paintCount++;tv.texture.needsUpdate=true;}
    }
    if(water){
      const gap=Math.hypot(player.x-water.point.x,player.z-water.point.z-water.zOffset);
      if(blocked||gap>1.25){stopWater();return null;}
      water.elapsed+=dt;
      const completed=water.point.kind==='shower'&&!water.credited&&water.elapsed>=(water.reduced?.95:5.5);
      if(completed) water.credited=true;
      if(water.elapsed>=water.max)stopWater();
      else if(!water.reduced)water.fx.update(water.elapsed);
      return completed?'shower':null;
    }
    return null;
  }
  function reset(){stopTv();stopWater();restoreDuvet();}
  function tvState(){
    if(!tv)return null;
    const channel=homeTvFrame(tv.frame,tv.channel,tv.programClock);
    if(tv.guideRevision!==channel.program.revision){tv.guideRevision=channel.program.revision;tv.guide=tvGuide(tv.programClock);}
    return {name:tv.name,frame:tv.frame,shot:channel.shot,channel:channel.shot+1,title:channel.title,manual:tv.channel!==null,
      program:channel.program,guide:tv.guide.map(item=>({...item})),paintCount:tv.paintCount};
  }
  return {powerTv,changeTvChannel,tvState,powerWater,fitDuvet,restoreDuvet,reset,update,
    snapshot:()=>({tv:tvState(),
      water:water&&{id:water.point.id,drops:water.fx.drops,steam:water.fx.steamCount,elapsed:water.elapsed},
      duvet:duvet&&{id:duvet.bedId,tuck:duvet.tuck,z:duvet.mesh.position.z}})};
}
