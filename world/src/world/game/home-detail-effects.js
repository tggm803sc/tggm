import * as THREE from 'three';
import {FAMILY_SHOWER_TRAYS,occupiesShowerTray} from './family-bathroom-routines.js';
import {HOME_TV_CHANNELS,tvProgramAt,tvGuide} from './home-tv-program.js';
import {paintSportsCourt,holdReducedSportsArtwork} from './tv-sports-court.js';
import {paintMovieStory,holdReducedMovieArtwork} from './tv-movie-story.js';
import {paintNewsPresenter} from './tv-news-presenter.js';
export {HOME_TV_CHANNELS} from './home-tv-program.js';

const fixtures=rows=>Object.freeze(rows.map(row=>Object.freeze(row)));
export const CHESTER_BATH_FIXTURES=fixtures([
  {id:'chester-sink',kind:'sink',x:-5.6,z:1.83,sourceX:-5.6,sourceY:1.17,sourceZ:1.12,endY:.963,spread:.019},
  {id:'chester-shower',kind:'shower',x:-6.72,z:2.60,sourceX:-7.81,sourceY:1.88,sourceZ:2.55,endY:.135,spread:.23},
  {id:'chester-ensuite-sink',kind:'sink',x:6.2,z:-8.89,sourceX:6.2,sourceY:1.02,sourceZ:-9.57,endY:.853,spread:.022},
  {id:'chester-ensuite-shower',kind:'shower',x:6.59,z:-8.64,sourceX:7.52,sourceY:2.12,sourceZ:-9.42,endY:.095,spread:.19},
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
export const SISTER_TV=Object.freeze({x:-1.70,z:-9.02,radius:.24,screenZ:-10.19,name:'sister-bedroom-television-screen'});

export function bathControlAt(fixtures,player,{zOffset=0,clear=()=>true}={}){
  if (!Number.isFinite(player?.x)||!Number.isFinite(player?.z)) return null;
  let hit=null,dist=BATH_CONTROL_REACH;
  for(const point of fixtures){
    const tray=FAMILY_SHOWER_TRAYS.find(t=>t.id===point.id);
    const d=Math.min(Math.hypot(player.x-point.x,player.z-point.z-zOffset),tray?Math.hypot(player.x-tray.useX,player.z-tray.useZ-zOffset):Infinity);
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
    ctx.globalAlpha=1;paintMovieStory(ctx,w,h,frame,program);
  }else if(shot===4){
    // Original local illustrated presenter; silent caption-inspired motion, not audio lip sync.
    ctx.globalAlpha=1;
    paintNewsPresenter(ctx,w,h,frame,program);
  }else{
    ctx.globalAlpha=1;paintSportsCourt(ctx,w,h,frame,program);paintSportsScore(ctx,w,h,program);
  }
  ctx.globalAlpha=1;ctx.fillStyle='#080916';ctx.fillRect(0,h*.70,w,h*.30);
  ctx.fillStyle='#ffe4ba';ctx.font='700 '+Math.round(w*.067)+'px sans-serif';ctx.fillText(title,w*.03,h*.96,w*.69);
  ctx.font='600 '+Math.round(w*.045)+'px sans-serif';ctx.fillText(program.program,w*.03,h*.81,w*.94);
  ctx.fillStyle='#fcac9c';ctx.font='600 '+Math.round(w*.042)+'px sans-serif';ctx.fillText('CH '+(shot+1)+' · FICTIONAL',w*.03,h*.14,w*.70);
  ctx.fillText(program.clock,w*.77,h*.96,w*.20);
}

// Same-scene reduced-motion movie: keep the actual artwork pixels intact.
function paintMovieClockFooter(ctx,w,h,program){
  ctx.globalAlpha=1;ctx.fillStyle='#080916';ctx.fillRect(0,h*.70,w,h*.30);
  ctx.fillStyle='#ffe4ba';ctx.font='700 '+Math.round(w*.067)+'px sans-serif';ctx.fillText('TGG MOVIES',w*.03,h*.96,w*.69);
  ctx.font='600 '+Math.round(w*.045)+'px sans-serif';ctx.fillText(program.program,w*.03,h*.81,w*.94);
  ctx.fillStyle='#fcac9c';ctx.font='600 '+Math.round(w*.042)+'px sans-serif';ctx.fillText(program.clock,w*.77,h*.96,w*.20);
}

function paintSportsScore(ctx,w,h,program){
  const {homeScore,awayScore,quarter}=program.score;
  ctx.globalAlpha=1;ctx.fillStyle='#0a1420';ctx.fillRect(w*.27,h*.24,w*.46,h*.14);
  ctx.fillStyle='#fcf1d5';ctx.font='700 '+Math.round(w*.065)+'px sans-serif';ctx.fillText(homeScore+' : '+awayScore+'  Q'+quarter,w*.31,h*.34,w*.39);
}
function paintSportsClockFooter(ctx,w,h,program){
  paintSportsScore(ctx,w,h,program);
  ctx.globalAlpha=1;ctx.fillStyle='#080916';ctx.fillRect(0,h*.70,w,h*.30);
  ctx.fillStyle='#ffe4ba';ctx.font='700 '+Math.round(w*.067)+'px sans-serif';ctx.fillText('TGG SPORTS',w*.03,h*.96,w*.69);
  ctx.font='600 '+Math.round(w*.045)+'px sans-serif';ctx.fillText(program.program,w*.03,h*.81,w*.94);
  ctx.fillStyle='#fcac9c';ctx.font='600 '+Math.round(w*.042)+'px sans-serif';ctx.fillText(program.clock,w*.77,h*.96,w*.20);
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
    tv.paintedMovieProgram=null;tv.paintedSportsProgram=null;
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
    const selected=homeTvFrame(0,tv.channel,tv.programClock);
    tv.programRevision=selected.program.revision;
    tv.paintedMovieProgram=selected.shot===3?selected.program.programId:null;
    tv.paintedSportsProgram=selected.shot===5?selected.program.programId:null;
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
    const tray=FAMILY_SHOWER_TRAYS.find(t=>t.id===point.id);
    water={point,zOffset,fx,elapsed:0,wetElapsed:0,entered:false,tray,reduced,credited:false,max:tray?22:reduced?1.2:point.kind==='shower'?12:8};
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
  function update(delta,player,{blocked=false,programClock,grounded=true}={}){
    const dt=Math.min(.25,Math.max(0,Number(delta)||0));
    if(tv&&!blocked){
      if(programClock)tv.programClock=programClock;
      if(!tv.reduced)tv.seconds+=dt;
      const frame=tv.reduced?0:Math.floor(tv.seconds*12);
      const next=homeTvFrame(frame,tv.channel,tv.programClock),revision=next.program.revision;
      // Render no more than existing 12fps; reduced-motion draws only on program/time changes or tuning.
      if(frame!==tv.frame||(tv.reduced&&revision!==tv.programRevision)){
        const hold=holdReducedMovieArtwork({reduced:tv.reduced,frame,previousFrame:tv.frame,shot:next.shot,programId:next.program.programId,paintedProgram:tv.paintedMovieProgram});
        const holdSports=holdReducedSportsArtwork({reduced:tv.reduced,frame,previousFrame:tv.frame,shot:next.shot,programId:next.program.programId,paintedProgram:tv.paintedSportsProgram});
        tv.frame=frame;tv.programRevision=revision;
        if(hold)paintMovieClockFooter(tv.ctx,tv.canvas.width,tv.canvas.height,next.program);
        else if(holdSports)paintSportsClockFooter(tv.ctx,tv.canvas.width,tv.canvas.height,next.program);
        else paintTv(tv.ctx,tv.canvas.width,tv.canvas.height,frame,tv.channel,tv.programClock);
        tv.paintedMovieProgram=next.shot===3?next.program.programId:null;
        tv.paintedSportsProgram=next.shot===5?next.program.programId:null;
        tv.paintCount++;tv.texture.needsUpdate=true;}
    }
    if(water){
      const tray=water.tray;
      const gap=Math.min(Math.hypot(player.x-water.point.x,player.z-water.point.z-water.zOffset),
        tray?Math.hypot(player.x-tray.useX,player.z-tray.useZ-water.zOffset):Infinity);
      if(blocked||gap>1.25){stopWater();return null;}
      water.elapsed+=dt;
      const inTray=!!tray&&grounded&&occupiesShowerTray(water.point,player,water.zOffset);
      if(tray){
        if(water.entered&&!inTray){stopWater();return null;}
        if(inTray){water.entered=true;water.wetElapsed+=dt;}
      }
      const completed=water.point.kind==='shower'&&!water.credited&&
        (tray?water.wetElapsed:water.elapsed)>=(water.reduced?.95:5.5);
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
      water:water&&{id:water.point.id,drops:water.fx.drops,steam:water.fx.steamCount,elapsed:water.elapsed,entered:water.entered,wetElapsed:water.wetElapsed},
      duvet:duvet&&{id:duvet.bedId,tuck:duvet.tuck,z:duvet.mesh.position.z}})};
}
