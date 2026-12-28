/**
 * Studio 808 — interior control room and the session scene.
 */
import * as THREE from 'three';
import { finishStudioSurface } from './studio-material-kit.js';
import { roofVolume } from './weather-exclusion.js';
import { box, material, signBoard } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { dressInterior } from './interior-dressing.js';
import { roomMixState } from './concert-staging.js';
import { mountStudioSessionSet, studioSessionCrew } from './studio-session-set.js';
import { musicRoomDressing, mountNextgenSceneDressing } from './nextgen-scene-dressing.js';

/** The mission and walk-in versions use the same 3D desk. */
export function installStudioRoomMixer(root, {deskY=1.164,deskZ=3.41,screenY=2.5,screenZ=4,facing=Math.PI,wallScreen=null,desktopScreen=null}={}) {
  // Physical desk strips: visible travel on three controls, not decorative rails.
  const caps = [];
  const rack = material('#252731', { metalness: .32 });
  for (let i = 0; i < 3; i++) {
    const x = -1.18 + 1.18 * i;
    root.add(box(.087,.014,.62,rack,[x,deskY,deskZ]));
    const cap = box(.23,.073,.145,material(['#e8d6b0','#8ce5b8','#81c7e8'][i],{metalness:.32}),[x,deskY+.037,deskZ]);
    cap.name = 'studio-808-' + ['trim-fader','low-eq','high-eq'][i];
    root.add(cap);
    caps.push(cap);
  }
  // Screen with a waveform.
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 1024;
  screenCanvas.height = 512;
  const ctx = screenCanvas.getContext('2d');
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  let currentMix = roomMixState(), lastPaint = -Infinity, livePeak = 0;
  function paintMixer(samples = null) {
    if (!ctx) return;
    const W=1024,H=512;
    ctx.fillStyle='#11191e'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#253237'; ctx.fillRect(0,0,W,53);
    ctx.font='bold 20px sans-serif'; ctx.fillStyle='#9fe1d3';
    ctx.fillText('TGG SOUND  /  STUDIO 808',22,33);
    ctx.font='15px monospace'; ctx.fillStyle=samples?.length?'#eeac77':'#a9bec0';
    ctx.fillText(samples?.length?'● LIVE INPUT':'○ READY · NO INPUT',777,33);
    ctx.fillStyle='#1e292e';ctx.fillRect(0,53,174,459);
    ctx.fillStyle='#18242a';ctx.fillRect(174,53,850,34);
    ctx.font='14px monospace';ctx.fillStyle='#a5b9bc';
    for(let i=0;i<9;i++){
      const x=180+i*92; ctx.fillText(String(i+1).padStart(2,'0'),x+7,76);
      ctx.fillStyle='#304047';ctx.fillRect(x,87,1,315);ctx.fillStyle='#a5b9bc';
    }
    const rows=[['01 · VOCAL','#55bbaf'],['02 · BACKING','#758bca'],['03 · AD LIB','#d3a278'],['04 · MIX BUS','#9bb397']];
    for(let i=0;i<4;i++){
      const y=87+i*78;
      ctx.fillStyle=i%2?'#182329':'#1c2a30';ctx.fillRect(174,y,850,77);
      ctx.fillStyle=rows[i][1];ctx.fillRect(10,y+9,4,58);
      ctx.font='15px monospace';ctx.fillText(rows[i][0],24,y+29);
      ctx.fillStyle='#82949a';ctx.font='12px monospace';ctx.fillText(i===0&&samples?.length?'INPUT':'STANDBY',24,y+51);
      for(let beat=1;beat<9;beat++){ctx.fillStyle='#2c3e44';ctx.fillRect(174+beat*92,y,1,77);}
    }
    let peak=0;
    if(samples?.length){
      ctx.fillStyle='#235653';ctx.fillRect(182,96,824,59);
      ctx.strokeStyle='#a1f1d9';ctx.lineWidth=2;ctx.beginPath();
      for(let i=0;i<samples.length;i++){
        const level=(samples[i]-128)/128;peak=Math.max(peak,Math.abs(level));
        const x=182+824*i/Math.max(1,samples.length-1), y=126-level*25;
        if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }ctx.stroke();
    } else {
      ctx.fillStyle='#719a9b';ctx.font='14px monospace';ctx.fillText('Waiting for a session signal',194,132);
    }
    livePeak=peak;
    ctx.fillStyle='#253338';ctx.fillRect(0,402,W,110);
    ctx.font='14px monospace';ctx.fillStyle='#b6c9c9';
    ctx.fillText('TRIM '+currentMix.gainDb+' dB    LOW '+currentMix.lowDb+' dB    HIGH '+currentMix.highDb+' dB',22,429);
    ctx.fillStyle='#121c21';ctx.fillRect(22,454,980,22);
    ctx.fillStyle=peak>.9?'#ffc18b':'#72dec0';ctx.fillRect(22,454,980*peak,22);
    ctx.font='13px monospace';ctx.fillStyle='#a8b9ba';ctx.fillText('INPUT PEAK  '+Math.round(peak*100)+'%',22,498);
    screenTexture.needsUpdate=true;
  }
  const roomMixer = {
    chain:()=>({...currentMix}),
    snapshot:()=>({ ...currentMix, livePeak, travel:caps.map(cap=>cap.position.z) }),
    adjust(key,step){ this.update({...currentMix,[key]:currentMix[key]+step}); },
    update(chain,samples=null) {
      currentMix=roomMixState(chain);
      ['gainDb','lowDb','highDb'].forEach((key,i)=>{caps[i].position.z=deskZ+currentMix[key]/(i===0?24:18)*.24;});
      const at=performance.now();
      if (!samples || at-lastPaint>=75){lastPaint=samples?at:-Infinity;paintMixer(samples);}
    },
  };
  root.userData.roomMixer = roomMixer;
  paintMixer();
  const displayMaterial = new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false });
  function addDisplay(x,y,z,w,h,name) {
    const bezel=box(w+.13,h+.13,.10,material('#10171a',{metalness:.32}),[x,y,z-Math.cos(facing)*.065]);
    bezel.rotation.y=facing; root.add(bezel);
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(w,h),displayMaterial);
    screen.position.set(x,y,z);screen.rotation.y=facing;screen.name=name;root.add(screen);
    return screen;
  }
  if(desktopScreen?.dual){
    const w=desktopScreen.width/2-.075;
    addDisplay(-desktopScreen.width/4-.06,screenY,screenZ,w,desktopScreen.height,'studio-808-booth-waveform');
    addDisplay(desktopScreen.width/4+.06,screenY,screenZ,w,desktopScreen.height,'studio-808-secondary-meter-display');
  }else addDisplay(0,screenY,screenZ,desktopScreen?.width??3.4,desktopScreen?.height??1.6,'studio-808-booth-waveform');
  if (wallScreen) addDisplay(wallScreen.x,wallScreen.y,wallScreen.z,wallScreen.width,wallScreen.height,'studio-808-daw-wall-display');
  return roomMixer;
}

export function buildStudio({ settings = {} } = {}) {
  const withPracticals=(settings.dynamicLights ?? 4)>0;
  const root=new THREE.Group();
  root.name='scene-studio';
  const colliders=[];
  const width=16,depth=13,height=4.6;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),
    new THREE.MeshStandardMaterial({color:'#756d63',roughness:.75}));
  floor.rotation.x=-Math.PI/2;
  floor.name='studio-808-session-polished-floor';
  floor.receiveShadow=true;root.add(floor);
  const wallMat=material('#394448',{roughness:.95});
  finishStudioSurface(wallMat,'plaster',{mobile:!withPracticals,repeat:[3,1]});
  function wall(w,h,d,x,y,z,tag) {
    root.add(box(w,h,d,wallMat,[x,y,z]));
    if(tag)colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,tag});
  }
  wall(width,height,.30,0,height/2,-depth/2,'wall');
  wall(.30,height,depth,-width/2,height/2,0,'wall');
  wall(.30,height,depth,width/2,height/2,0,'wall');
  // The south doorway is intentionally open; the walk-out trigger is stable.
  const jamb=(width-2.2)/2;
  wall(jamb,height,.30,-1.1-jamb/2,height/2,depth/2,'wall');
  wall(jamb,height,.30,1.1+jamb/2,height/2,depth/2,'wall');
  wall(2.2,height-3.2,.30,0,3.2+(height-3.2)/2,depth/2);
  root.add(box(width,.20,depth,material('#222c31'),[0,height,0]));
  mountStudioSessionSet(root,colliders,floor,{variant:'mission',settings});
  const roomMixer=installStudioRoomMixer(root,{
    deskY:1.164,deskZ:3.41,screenY:1.92,screenZ:3.80,facing:Math.PI,desktopScreen:{width:3.3,height:.91,dual:true},
    wallScreen:{x:2.9,y:3.76,z:depth/2-.24,width:3.6,height:1.38},
  });
  const doorSign=signBoard('STUDIO 808','EXIT · STUDIO ROW',{width:2.0,height:.42,color:'#b9ddcc',background:'#132126'});
  doorSign.position.set(0,3.52,depth/2-.27);doorSign.rotation.y=Math.PI;root.add(doorSign);
  const practical=new THREE.PointLight('#e7efeb',withPracticals?210:115,18,2);
  practical.position.set(0,4,0);root.add(practical);
  if(withPracticals){
    const booth=new THREE.PointLight('#ffce94',42,8,2);booth.position.set(-5.85,2.7,3.85);root.add(booth);
    const rim=new THREE.PointLight('#8fdbd4',40,13,2);rim.position.set(0,2.8,2.4);root.add(rim);
  }
  const marker=new THREE.Mesh(new THREE.RingGeometry(.9,1.15,30),
    new THREE.MeshBasicMaterial({color:'#7cf6c9',transparent:true,opacity:.6,side:THREE.DoubleSide}));
  marker.rotation.x=-Math.PI/2;marker.position.set(0,.04,1.9);root.add(marker);
  const npcs=[{
    id:'maya-osei',position:{x:4.6,z:1.4},heading:-1.1,label:'Maya Osei',name:'Maya',
    role:'Producer · Studio 808',lines:{
      idle:'The console is warm. That is the only free thing in this room.',
      near:'Eight bars. Four tracks. Make me not delete it.',
    },
  },...studioSessionCrew('mission')];
  dressInterior(root,{
    kind:'studio',palette:{trim:'#c49a64',accent:'#8fdbd4',light:'#e7efeb'},
    bounds:{minX:-7.4,maxX:7.4,minZ:-6,maxZ:6},ceiling:height,
    profile:settings?.id||settings?.profile||'pc',rug:false,overhead:false,pools:false,wallArt:false,planting:false,
  });
  const nextgenDressing=mountNextgenSceneDressing(root,musicRoomDressing({
    kind:'studio-808-session',ceiling:height,north:-depth/2+.46,
    span:4.8,trim:'#c49a64',accent:'#8fdbd4',
  }),[floor]);
  return {
    root,roomMixer,nextgenDressing,nextgenReflectors:nextgenDressing.getReflectors,colliders,npcs,
    spawn:{x:0,z:-4.5,heading:0},
    grounds:[{minX:-7.4,maxX:7.4,minZ:-6,maxZ:6,top:0,y:0,tag:'studio-floor'}],
    indoor:true,ceiling:height,
    weatherExclusions:[roofVolume('studio',0,0,width,depth,height+.1)],
    console:{x:0,z:1.9,radius:2.4},
    bounds:{minX:-7.4,maxX:7.4,minZ:-6,maxZ:6},
    doorExit:defineDoorExit({
      from:'scene-studio',to:'scene-district',axis:'z',z:5.6,minX:-1.0,maxX:1.0,
      spawn:{x:-124,z:-112.8,heading:Math.PI},
      label:'Studio 808 · Studio Row · back on the street',
    }),
    map:{roads:[],buildings:[{x:0,z:0,w:width,d:depth,label:'Studio 808'}],
      zones:[{x:0,z:1.9,r:2.4,label:'Console'}]},
  };
}
