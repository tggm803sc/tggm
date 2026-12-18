import * as THREE from 'three';
import { STREETBALL_BOUNDS } from '../streetball.js';
import { resolveDrip } from '../avatar/drip.js';

const PERIOD = 16;
const COURT_PALETTE = [0x4ebba4, 0xe1804d, 0xcfc575, 0xa779b5, 0x3b82a2, 0xd0a566];
const SKIN = [0x6d4533, 0xad7557, 0x905d42, 0x492f26, 0xbf8766, 0x775140];
export function courtScoreboard(game) {
  if (!game) return { home: 0, away: 0, clock: 0, shot: 0, status: 'PICKUP READY' };
  return {
    home: game.score.home, away: game.score.away,
    clock: Math.max(0, Math.ceil(game.clock)), shot: Math.max(0, Math.ceil(game.possessionClock)),
    status: game.result ? 'FINAL' : game.overtime ? 'OVERTIME' : 'LIVE PICKUP',
  };
}
export function courtMotion(time, hoopX) {
  const phase = ((time % PERIOD) + PERIOD) % PERIOD;
  const side = Math.floor(time / PERIOD) % 2 === 0 ? 1 : -1;
  const aim = side * hoopX;
  const base = (x, z, yaw, stride=0) => ({ x: x*side, z, yaw: yaw*side, stride });
  const lineup = [
    base(-3.3 + Math.min(1, phase/7)*7.7, .54*Math.sin(phase*.79), 1.35, phase<7?1:0),
    base(-.8+Math.min(1,phase/7)*6.4, -1.7+Math.sin(phase*.58)*.72, -1.35, .55),
    base(-2.5+Math.min(1,phase/7)*2.8, 3.3+Math.sin(phase*.45)*.7, 1.20, .6),
  ];
  const lead = lineup[0];
  const targetZ = 0;
  let ball;
  if (phase < 7.4) {
    ball = {x:lead.x + .30*side, y:.21+.97*Math.abs(Math.sin(phase*5.5)), z:lead.z+.39*side};
  } else if (phase < 8.8) {
    const t = (phase - 7.4)/1.4;
    const y = 1.80 + t*1.25 + Math.sin(t*Math.PI)*2.1;
    ball = { x:lead.x + (aim-lead.x)*t, y, z:lead.z*(1-t)+targetZ*t };
  } else {
    const t = phase-8.8;
    ball = { x:aim-.45*side*Math.min(3,t), y:.21+2.84*Math.exp(-t*1.4)*Math.abs(Math.cos(t*4.2)), z:targetZ+.9*Math.min(t,2) };
  }
  return {lineup,ball};
}

const standard = color => new THREE.MeshStandardMaterial({color,roughness:.77});
const jersey = COURT_PALETTE.map(standard), skin = SKIN.map(standard);
const shorts = standard(0x28343a), shoes=standard(0xe2dacf), rubber=standard(0x3d2a24);
const geometry = {
  body:new THREE.CapsuleGeometry(.22,.32,2,7), head:new THREE.SphereGeometry(.127,9,6),
  arm:new THREE.CapsuleGeometry(.052,.23,2,5), leg:new THREE.CapsuleGeometry(.075,.25,2,6),
  shoe:new THREE.BoxGeometry(.15,.092,.23), ball:new THREE.SphereGeometry(.122,14,10),
  seam:new THREE.TorusGeometry(.122,.005,4,16),
};
const ballMaterial=standard(0xde7830);
function mesh(parent,model,mat,x,y,z) {
  const m=new THREE.Mesh(model,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function player(parent,i) {
  const g=new THREE.Group();g.name='chester-court-baller-'+(i+1);parent.add(g);
  const shirt=mesh(g,geometry.body,jersey[i],0,1.20,0);
  shirt.name='chester-court-shirt';
  shirt.scale.z=.77;
  mesh(g,geometry.head,skin[i],0,1.68,0);
  mesh(g,geometry.body,shorts,0,.88,0).scale.set(.92,.40,.80);
  const arms=[], legs=[], kicks=[];
  for(const s of [-1,1]){
    const leg=new THREE.Group();g.add(leg);leg.position.set(s*.113,.73,0);
    mesh(leg,geometry.leg,skin[i],0,-.37,0).scale.y=1.75;
    const shoe=mesh(leg,geometry.shoe,shoes,0,-.67,.045);
    shoe.name='chester-court-sneaker'; kicks.push(shoe);
    const arm=new THREE.Group();g.add(arm);arm.position.set(s*.25,1.42,0);arm.rotation.z=s*.29;
    mesh(arm,geometry.arm,skin[i],0,-.218,0).scale.y=1.4;
    arms.push(arm);legs.push(leg);
  }
  return {g,arms,legs,shirt,kicks,originalShirt:jersey[i]};
}

function makeCourtLook(ambientRoot) {
  const root = new THREE.Group(); root.name = 'chester-court-player-wardrobe';
  root.visible=false; ambientRoot.add(root);
  const cloth=standard(0xffffff), kicks=standard(0xffffff), hatPaint=standard(0xffffff);
  const hairPaint=standard(0xffffff), chainPaint=standard(0xffffff);
  chainPaint.roughness=.24; chainPaint.metalness=.65;
  const topper=mesh(root,geometry.head,hatPaint,0,1.745,0);
  topper.name='chester-court-player-hat';
  const brim=mesh(root,geometry.shoe,hatPaint,0,1.706,.118); brim.scale.set(1.48,.26,.61);
  const hair=new THREE.Group(); hair.name='chester-court-player-hair'; root.add(hair);
  const puff=mesh(hair,geometry.head,hairPaint,0,1.766,0);
  for(let i=0;i<5;i++){
    const angle=.7+i*1.37;
    mesh(hair,geometry.head,hairPaint,.09*Math.cos(angle),1.782,.077*Math.sin(angle)).scale.setScalar(.29);
  }
  const hood=mesh(root,geometry.head,cloth,0,1.407,-.129);
  hood.scale.set(1.06,.65,.63); hood.name='chester-court-player-hood';
  const chain=mesh(root,geometry.seam,chainPaint,0,1.379,.171);
  chain.scale.set(.91,.72,1); chain.name='chester-court-player-chain';
  // Retain the private shoe material under the scene owner when no match is
  // running, so the normal scene disposer can release it after being worn.
  mesh(root,geometry.shoe,kicks,0,0,0).visible=false;
  let saved = null, gear = null, bound = null;
  function wear(actor) {
    if (bound) {
      bound.shirt.material=bound.originalShirt;
      bound.kicks.forEach(shoe=>{shoe.material=shoes;});
    }
    bound = actor;
    if (!actor || !saved) { root.visible=false; ambientRoot.add(root); return; }
    const top=saved.top.color||gear?.jacketColor;
    const sneaker=saved.sneakers.color||gear?.sneakerColor;
    if (top) {cloth.color.set(top);actor.shirt.material=cloth;}
    if (sneaker) {kicks.color.set(sneaker);actor.kicks.forEach(shoe=>{shoe.material=kicks;});}
    topper.visible=Boolean(saved.hat.color); brim.visible=saved.hat.id==='chester-cap';
    if (topper.visible) {
      hatPaint.color.set(saved.hat.color);
      topper.scale.set(1.08,saved.hat.id==='chester-cap'?.61:.75,1.07);
    }
    hair.visible=!topper.visible&&(saved.hair.id!=='original'||Boolean(saved.hairColor.color));
    if (hair.visible) {
      hairPaint.color.set(saved.hairColor.color||'#21191a');
      puff.scale.set(.96,saved.hair.id==='wave-fade'?.37:.60,.95);
      hair.children.slice(1).forEach((coil,i)=>{
        coil.visible=saved.hair.id==='textured-crop'||saved.hair.id==='short-locs';
        coil.position.y=saved.hair.id==='short-locs' ? 1.769 - Math.abs(i-2)*.025 : 1.788;
      });
    }
    hood.visible=Boolean(top)&&saved.top.id.endsWith('hoodie');
    chain.visible=Boolean(saved.chain.color);
    if (chain.visible) chainPaint.color.set(saved.chain.color);
    root.visible=true; actor.g.add(root);
  }
  return {
    get actor(){return bound;},
    set(avatar){saved=resolveDrip(avatar?.drip);gear=avatar?.streetballGear;wear(bound);},
    wear,
  };
}

function makeBoard(parent,width,y) {
  const post=standard(0x273137), frame=standard(0x172025);
  // Both posts are beyond the marked boundary, leaving the court and entry aisle open.
  for(const x of [-1.64,1.64])mesh(parent,new THREE.BoxGeometry(.12,2.93,.12),post,x,y+1.47,width/2+.75);
  mesh(parent,new THREE.BoxGeometry(4.13,1.45,.22),frame,0,y+2.68,width/2+.75).name='chester-court-scoreboard';
  const screen=new THREE.MeshBasicMaterial({color:0x12232a});
  const m=mesh(parent,new THREE.PlaneGeometry(3.91,1.25),screen,0,y+2.68,width/2+.628);
  m.rotation.y=Math.PI;
  const canvas=globalThis.document?.createElement?.('canvas');
  const ctx=canvas?.getContext?.('2d');
  if(ctx){
    canvas.width=768;canvas.height=252;
    screen.color.set(0xffffff);
    screen.map=new THREE.CanvasTexture(canvas);screen.map.colorSpace=THREE.SRGBColorSpace;
  }
  let key;
  return info=>{
    const next=JSON.stringify(info);
    if(next===key)return;
    key=next;
    m.userData.scoreboard=info;
    if(!ctx)return;
    ctx.fillStyle='#0a151c';ctx.fillRect(0,0,768,252);
    ctx.fillStyle='#173943';ctx.fillRect(0,0,768,64);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#d1e5eb';ctx.font='bold 38px system-ui';ctx.fillText('CHESTER PARK  /  '+info.status,384,31);
    ctx.fillStyle='#79afbc';ctx.font='bold 31px system-ui';
    ['HOME','GAME','SHOT','AWAY'].forEach((label,i)=>ctx.fillText(label,102+i*188,99));
    const fmt=n=>String(n).padStart(2,'0');
    const game=fmt(Math.floor(info.clock/60))+':'+fmt(info.clock%60);
    [fmt(info.home),game,fmt(info.shot),fmt(info.away)].forEach((value,i)=>{
      ctx.fillStyle=i===2&&info.shot<=4?'#fc8467':'#ffd174';ctx.font='bold '+(i===1?62:79)+'px monospace';
      ctx.fillText(value,102+i*188,178);
    });
    screen.map.needsUpdate=true;
  };
}

// Two damped degrees of motion. The attachment ring never moves and the
// deformation returns to rest quickly even after repeated made shots.
export function courtNetMotion(seconds, side = 1) {
  if(!Number.isFinite(seconds)||seconds<0||seconds>=1.55)return {x:0,z:0,pull:0};
  const fall=Math.exp(-seconds*4.5);
  return {x:side*.15*Math.sin(seconds*17)*fall,z:.055*Math.sin(seconds*26)*fall,
    pull:.13*Math.sin(seconds*21)*fall};
}
function makeNet(parent,{x,side},y) {
  const portions=8, data=new Float32Array(portions*4*6);
  const geometry=new THREE.BufferGeometry();
  const attribute=new THREE.BufferAttribute(data,3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',attribute);
  const lines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:side<0?0xe9dec6:0xb5c7ca}));
  lines.position.set(x,y+3.05,0);lines.name=side<0?'chester-nylon-net':'chester-chain-net';lines.frustumCulled=false;
  parent.add(lines);
  let active=false;
  function update(seconds){
    const moving=seconds<1.55;
    if(!moving&&!active)return;
    active=moving;
    const {x:dx,z:dz,pull}=courtNetMotion(seconds,side);
    let i=0;
    function add(index,ring) {
      const angle=(index+ring*.5)*Math.PI/4;
      const r=[.21,.145,.118][ring], bend=ring*.5;
      data[i++]=Math.cos(angle)*r+dx*bend*bend;
      data[i++]=-(ring*.185+pull*bend);
      data[i++]=Math.sin(angle)*r+dz*bend*bend;
    }
    for(let j=0;j<portions;j++) for(let ring=0;ring<2;ring++) {
      add(j,ring);add(j,ring+1);add(j,ring);add(j-1,ring+1);
    }
    attribute.needsUpdate=true;
  }
  update(0);return {side,update};
}
function makeSpectators(parent,y,z) {
  const xs=[-6,-4.65,4.8], model=new THREE.Object3D();
  const body=new THREE.InstancedMesh(geometry.body,standard(0xffffff),xs.length);
  const head=new THREE.InstancedMesh(geometry.head,standard(0xffffff),xs.length);
  const arms=new THREE.InstancedMesh(geometry.arm,standard(0xffffff),xs.length*2);
  body.name='chester-court-spectator-torsos';head.name='chester-court-spectator-heads';
  arms.name='chester-court-spectator-cheers';arms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arms.frustumCulled=false;
  const pivot=new THREE.Object3D(), local=new THREE.Object3D();
  local.position.y=-.18;local.updateMatrix();
  xs.forEach((x,i)=>{
    model.position.set(x,y+.8,z);model.updateMatrix();body.setMatrixAt(i,model.matrix);body.setColorAt(i,jersey[i+2].color);
    model.position.y=y+1.28;model.updateMatrix();head.setMatrixAt(i,model.matrix);head.setColorAt(i,skin[i+2].color);
    arms.setColorAt(i*2,skin[i+2].color);arms.setColorAt(i*2+1,skin[i+2].color);
  });
  parent.add(body,head,arms);
  let idle=false;
  return (cheer,time)=>{
    if(!cheer&&idle)return;
    idle=!cheer;
    for(let i=0;i<xs.length;i++)for(let j=0;j<2;j++){
      const sign=j===0?-1:1;
      pivot.position.set(xs[i]+sign*.21,y+1.01,z);
      pivot.rotation.set(-cheer*(1.8+.44*Math.sin(time*18+i+j)),Math.PI,sign*(.22+cheer*.38));
      pivot.updateMatrix();model.matrix.multiplyMatrices(pivot.matrix,local.matrix);
      arms.setMatrixAt(i*2+j,model.matrix);
    }
    arms.instanceMatrix.needsUpdate=true;
  };
}

export function mountChesterCourtLife(parent,{length,width,y,netAnchors=[]}) {
  const root=new THREE.Group();root.name='chester-court-ambient-pickup';parent.add(root);
  const people=COURT_PALETTE.map((_,i)=>player(root,i));
  const ball=new THREE.Group();ball.name='chester-court-basketball';root.add(ball);
  mesh(ball,geometry.ball,ballMaterial,0,0,0);
  for(const ax of ['x','y','z'])mesh(ball,geometry.seam,rubber,0,0,0).rotation[ax]=Math.PI/2;
  const board=makeBoard(root,width,y);
  const outfit=makeCourtLook(root);
  const nets=netAnchors.map(anchor=>makeNet(root,anchor,y));
  const updateSpectators=makeSpectators(root,y,width/2+.63);
  const boom=mesh(root,new THREE.BoxGeometry(.57,.25,.22),shorts,-3.8,y+.22,width/2+.67);
  boom.name='chester-court-boombox';
  let time=0,game=null,netSide=0,netTime=-10,lastHit=null,lastAmbient=-1;
  function strike(side){netSide=side;netTime=time;}
  function update(delta,focus){
    if(focus&&Math.hypot(focus.x-parent.position.x,focus.z-parent.position.z)>95)return;
    time+=Math.max(0,Math.min(.15,delta));
    const show=courtMotion(time,length/2-1.7);
    const cycle=Math.floor(time/PERIOD);
    if(!game && time%PERIOD>=8.8 && lastAmbient!==cycle){
      lastAmbient=cycle;strike(cycle%2===0?1:-1);
    }
    for(const net of nets)net.update(net.side===netSide?time-netTime:2);
    const cheer=Math.max(0,1-(time-netTime)/1.4);
    updateSpectators(cheer,time);
    const dims=STREETBALL_BOUNDS;
    const project=(x,z)=>[z/(dims.maxZ-dims.minZ)*(length-1.2),x/(dims.maxX-dims.minX)*(width-1.0)];
    for(const [i,{g,arms,legs}] of people.entries()){
      const actor=game?.actors[i];
      g.visible=!!actor||(!game&&i<show.lineup.length);
      if(!g.visible)continue;
      const lineup=actor?project(actor.x,actor.z):null;
      const pose=lineup?{x:lineup[0],z:lineup[1],yaw:actor.team==='home'?-Math.PI/2:Math.PI/2,stride:.34}:show.lineup[i];
      const step=Math.sin(time*9+i*1.7)*pose.stride;
      const shooting=actor && game.flight?.kind==='shot' && game.flight.shooterId===actor.id;
      const gather=actor?.id===game?.playerId && game?.shot?.active;
      const jumpProgress=shooting ? 1-game.flight.remaining/game.flight.duration : 0;
      const jump=shooting ? .30*Math.sin(Math.PI*Math.max(0,Math.min(1,jumpProgress*1.45))) : 0;
      g.position.set(pose.x,y+Math.abs(step)*.055+jump,pose.z);g.rotation.y=pose.yaw;
      legs[0].rotation.x=step*.50-jump*.55;legs[1].rotation.x=-step*.50-jump*.55;
      const lift=shooting ? 1.7-Math.min(1,jumpProgress)*1.3
        : gather ? .5+game.shot.meter*.8
          : i===0&&!actor&&time%PERIOD>7&&time%PERIOD<8.1 ? 1.18 : .21;
      arms[0].rotation.x=-lift+step*.51;
      arms[1].rotation.x=-lift*.67-step*.49;
    }
    if(game){
      const owner=game.actors.find(actor=>actor.id===game.ball.ownerId);
      const [x,z]=project(owner?.x??game.ball.x,owner?.z??game.ball.z);
      ball.position.set(x,y+(owner?.id?(.24+.86*Math.abs(Math.sin(time*7))):(game.ball.height || 1.6)),z+.23);
    }else ball.position.set(show.ball.x,y+show.ball.y,show.ball.z);
    ball.rotation.x=time*5.4;
  }
  board(courtScoreboard(null));update(0);
  return {
    cameraFocus:{x:parent.position.x,z:parent.position.z},
    update,
    setLook(avatar){outfit.set(avatar);},
    setGame(next){
      game=next;
      const hit=game?.netHit && game.id+':'+game.netHit.serial;
      if(hit && hit!==lastHit){lastHit=hit;strike(game.netHit.side);}
      const controller=game?.actors?.findIndex(actor=>actor.id===game.playerId) ?? -1;
      const lead=people[controller]||null;
      if(outfit.actor!==lead)outfit.wear(lead);
      board(courtScoreboard(game));
    },
  };
}
