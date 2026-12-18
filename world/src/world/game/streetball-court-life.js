import * as THREE from 'three';
import { baselineCourtCamera, courtLocalPoint } from './on-court-camera.js';
import { courtCarryPose } from './court-grip.js';
import { resolveDrip } from '../avatar/drip.js';

const PERIOD = 16;
const COURT_PALETTE = [0x4ebba4, 0xe1804d, 0xcfc575, 0xa779b5, 0x3b82a2, 0xd0a566];
const SKIN = [0x6d4533, 0xad7557, 0x905d42, 0x492f26, 0xbf8766, 0x775140];
export function courtScoreboard(game) {
  if (!game) return { home: 0, away: 0, clock: 0, shot: 0, status: 'PICKUP READY' };
  return {
    home: game.score.home, away: game.score.away,
    clock: Math.max(0, Math.ceil(game.clock)), shot: Math.max(0, Math.ceil(game.possessionClock)),
    status: game.mode==='practice' ? 'SHOOTAROUND' : game.result ? 'FINAL' : game.overtime ? 'OVERTIME' : 'LIVE PICKUP',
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

export function mountChesterCourtLife(parent,plan,{ambient=true}={}) {
  const {length,width,y}=plan;
  const root=new THREE.Group();root.name='chester-court-ambient-pickup';parent.add(root);
  const people=COURT_PALETTE.map((_,i)=>player(root,i));
  const ball=new THREE.Group();ball.name='chester-court-basketball';root.add(ball);
  mesh(ball,geometry.ball,ballMaterial,0,0,0);
  for(const ax of ['x','y','z'])mesh(ball,geometry.seam,rubber,0,0,0).rotation[ax]=Math.PI/2;
  const board=ambient ? makeBoard(root,width,y) : ()=>{};
  const outfit=makeCourtLook(root);
  const ring=new THREE.Group();ring.name='court-stamina-ring';root.add(ring);ring.visible=false;
  const ringMesh=(color,opacity)=>{
    const solid=mesh(ring,new THREE.RingGeometry(.53,.60,48,1),
      new THREE.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false}),0,0,0);
    solid.rotation.x=-Math.PI/2;
    return solid;
  };
  const staminaRail=ringMesh(0x131d2a,.80);
  const staminaFill=ringMesh(0x66eaca,.96);
  staminaRail.position.y=.002;
  staminaFill.position.y=.004;
  // One reusable world-space meter. Billboard the arc toward the active
  // camera, but place it using the actual grip/ball position in the scene.
  const aim=new THREE.Group();aim.name='court-world-shot-arc';aim.visible=false;root.add(aim);
  const sweep=2.55,start=-sweep/2,segments=40;
  const arcMesh=(a,b,n,from,through,color,z,opacity=1)=>{
    const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false});
    const arc=mesh(aim,new THREE.RingGeometry(a,b,n,1,from,through),material,0,0,z);
    return arc;
  };
  const rail=arcMesh(.232,.307,segments,start,sweep,0x07182d,0,.95);
  const sweet=arcMesh(.245,.295,8,-sweep*.065,sweep*.13,0x80dda1,.002);
  const fill=arcMesh(.249,.29,segments,start,sweep,0x8ee9f4,.004);
  rail.renderOrder=2;sweet.renderOrder=3;fill.renderOrder=4;
  const arcPlace=new THREE.Vector3(),arcOffset=new THREE.Vector3(),parentAim=new THREE.Quaternion();
  function updateShotArc(grip,camera){
    const shot=game?.shot;
    const green=game?.shotFeedback?.green&&game.shotFeedback.time>0;
    aim.visible=!!grip&&!preview&&!!(shot?.active||green);
    if(!aim.visible)return;
    arcOffset.set(.24,.25,.09).applyQuaternion(camera.quaternion);
    arcPlace.copy(grip).add(arcOffset);
    aim.position.copy(root.worldToLocal(arcPlace));
    aim.quaternion.copy(root.getWorldQuaternion(parentAim).invert().multiply(camera.quaternion));
    sweet.rotation.z=start+sweep*(shot?.sweetSpot??.66);
    const value=green?1:Math.max(0,Math.min(1,shot?.meter||0));
    fill.geometry.setDrawRange(0,Math.round(segments*value)*6);
    fill.material.color.setHex(green?0x53ff8e:0x8ee9f4);
  }
  let time=0,game=null,externalHero=false,liveView=null,preview=false,gather=0;
  function update(delta,focus){
    root.visible=Boolean(ambient||game);
    if(!root.visible||(!game&&focus&&Math.hypot(focus.x-parent.position.x,focus.z-parent.position.z)>95))return;
    time+=Math.max(0,Math.min(.15,delta));
    const show=courtMotion(time,length/2-1.7);
    const offenseYaw=Math.atan2(-1,0);
    for(const [i,{g,arms,legs}] of people.entries()){
      const actor=game?.actors[i];
      g.visible=(!!actor&&!(externalHero&&actor.id===game.playerId))||(!game&&i<show.lineup.length);
      if(!g.visible)continue;
      const point=actor?courtLocalPoint(actor.x,actor.z,plan):null;
      const stride=point&&delta>0?Math.min(1,Math.hypot(point.x-g.position.x,point.z-g.position.z)/(delta*3.1)):.44;
      const aim=actor ? (actor.team==='home'?offenseYaw:-offenseYaw) : show.lineup[i]?.yaw;
      const pose=point?{...point,yaw:aim,stride}:show.lineup[i];
      const step=Math.sin(time*9+i*1.7)*pose.stride;
      const firing=actor?.id&&game?.flight?.shooterId===actor.id?1-game.flight.remaining/game.flight.duration:0;
      g.position.set(pose.x,y+Math.abs(step)*.055+Math.sin(firing*Math.PI)*.26,pose.z);g.rotation.y=pose.yaw;
      legs[0].rotation.x=step*.50;legs[1].rotation.x=-step*.50;
      arms[0].rotation.x=-(i===0&&!actor&&time%PERIOD>7&&time%PERIOD<8.1?1.18:.21)+step*.51;
      arms[1].rotation.x=(actor&&game.ball.ownerId===actor.id?-.68-.4*Math.sin(time*8):-.22)-step*.35;
      if(firing>0){arms[0].rotation.x-=firing*2.2;arms[1].rotation.x-=firing*2.2;}
    }
    if(game){
      const owner=game.actors.find(actor=>actor.id===game.ball.ownerId);
      const point=courtLocalPoint(owner?.x??game.ball.x,owner?.z??game.ball.z,plan);
      const jordan=owner?.id===game.playerId;
      const charge=jordan&&game.shot?.active;
      gather=jordan?gather+((charge?1:0)-gather)*(1-Math.exp(-delta*(charge?13:17))):0;
      const carry=courtCarryPose(time,game.shot?.meter||0,jordan?gather:0);
      const handed=owner?.team==='away'?-1:1;
      ball.position.set(point.x-(owner?carry.forward*handed:0),y+(owner?carry.height:game.ball.height),
        point.z-(owner?carry.side*handed:0));
      liveView=game.actors.find(a=>a.id===game.playerId)||null;
      ring.visible=!!liveView&&!preview;
      if(ring.visible){
        const point=courtLocalPoint(liveView.x,liveView.z,plan);
        ring.position.set(point.x,y+.016,point.z);
        const remaining=Math.max(0,Math.min(1,Number(game.stamina)||0));
        staminaFill.geometry.setDrawRange(0,Math.round(48*remaining)*6);
        staminaFill.material.color.setHex(remaining<.25?0xf3b266:0x66eaca);
      }
    }else {
      liveView=null;ring.visible=false;aim.visible=false;gather=0;
      ball.position.set(show.ball.x,y+show.ball.y,show.ball.z);
    }
    ball.rotation.x=time*5.4;
  }
  board(courtScoreboard(null));update(0);
  return {
    dynamicRoot:root,
    courtId:ambient?'chester':'west-end',
    cameraFocus:{x:parent.position.x,z:parent.position.z},
    cameraView(portrait=false){
      if(!game||!liveView)return null;
      const view=baselineCourtCamera(liveView,plan,portrait);
      const flight=game.flight?.shooterId===game.playerId?game.flight:null;
      const release=flight ? 1-flight.remaining/flight.duration : 0;
      const leap=flight ? Math.sin(Math.PI*release)*(flight.style==='Dunk'?.70:.31)
        : liveView.courtPose?.kind==='rebound'?Math.sin(Math.PI*liveView.courtPose.remaining/.3)*.36:0;
      const carries=game.ball.ownerId===game.playerId;
      const grip=carries?ball.getWorldPosition(new THREE.Vector3()):null;
      const green=game.shotFeedback?.green&&game.shotFeedback.time>0;
      const meterView=game.shot?.active?grip:green?new THREE.Vector3(
        view.hero.x-Math.cos(view.heading)*.30+Math.sin(view.heading)*.43,view.hero.y+1.64+leap,
        view.hero.z+Math.sin(view.heading)*.30+Math.cos(view.heading)*.43,
      ):null;
      return {...view,leap,meterView,grip,gather,release,actor:liveView,playing:game.phase==='playing'};
    },
    setExternalHero(value){externalHero=value===true;},
    update,
    updateShotArc,
    indicators:()=>({stamina:ring.visible,arc:aim.visible}),
    setLook(avatar){outfit.set(avatar);},
    setGame(next,{showPreview=false}={}){
      game=next;preview=showPreview;
      if(!next)liveView=null;
      const controller=game?.actors?.findIndex(actor=>actor.id===game.playerId) ?? -1;
      const lead=people[controller]||null;
      if(outfit.actor!==lead)outfit.wear(lead);
      board(courtScoreboard(game));
    },
  };
}
