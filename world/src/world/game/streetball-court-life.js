import { chesterBaseline, chesterCourtLocal } from './chester-park-pickup.js';
import * as THREE from 'three';
import { resolveDrip } from '../avatar/drip.js';
import { sculptCrowdHead, sculptCrowdFeatures } from './crowd-figures.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
const jersey = COURT_PALETTE.map(standard), skin = SKIN.map(color =>
  new THREE.MeshStandardMaterial({color,roughness:.75,metalness:0}));
const shorts = standard(0x28343a), shoes=standard(0xe2dacf), rubber=standard(0x3d2a24);
const hairPaint = [0x231916,0x412b21,0x1c1511].map(standard);
const facePaint = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79});
function silhouette(rings, depth) {
  return new THREE.LatheGeometry(rings.map(([y,r])=>new THREE.Vector2(r,y)),10).scale(1,1,depth);
}
function oval(x,y,z) {
  return new THREE.SphereGeometry(1,9,7).scale(x,y,z);
}
const geometry = {
  // The shell tapers continuously from the rounded shoulder down to the hem.
  body:silhouette([[-.29,0],[-.29,.13],[-.25,.16],[-.05,.175],[.14,.211],[.22,.218],[.259,.17],[.279,.083],[.279,0]],.69),
  head:new THREE.SphereGeometry(.127,10,8),
  sculpt:sculptCrowdHead().translate(0,-1.588,.004),
  features:sculptCrowdFeatures().translate(0,-1.588,.004),
  pelvis:silhouette([[-.12,0],[-.12,.11],[-.055,.158],[.045,.167],[.11,.143],[.11,0]],.84),
  thigh:silhouette([[-.31,0],[-.31,.06],[-.23,.08],[-.08,.099],[0,.095],[.035,0]],.88),
  calf:silhouette([[-.36,0],[-.36,.032],[-.3,.037],[-.17,.055],[-.05,.061],[.03,.052],[.03,0]],.89),
  upperArm:silhouette([[-.25,0],[-.25,.032],[-.21,.043],[-.07,.056],[.02,.046],[.045,0]],.93),
  forearm:silhouette([[-.24,0],[-.24,.026],[-.19,.028],[-.075,.04],[.022,.042],[.022,0]],.94),
  palm:oval(.035,.055,.024),
  fingers:mergeGeometries([
    ...[-.02,-.006,.008,.021].map((x,i)=>oval(.008,.026-(i===3?.004:0),.008).translate(x,-.046,.004)),
    oval(.01,.022,.009).rotateZ(-.45).translate(-.028,-.005,.014),
  ]),
  ear:oval(.014,.026,.014), neck:oval(.055,.087,.054),
  fade:new THREE.SphereGeometry(.104,12,7,0,Math.PI*2,0,Math.PI*.43).scale(1,1.1,1.01),
  coil:mergeGeometries(Array.from({length:9},(_,i)=>{
    const theta=i*2.399963;
    return oval(.029,.025,.028).translate(.069*Math.cos(theta),.086+(i%3)*.012,.067*Math.sin(theta));
  })),
  shoe:oval(.076,.045,.128), sole:oval(.079,.019,.135),
  ball:new THREE.SphereGeometry(.122,14,10), seam:new THREE.TorusGeometry(.122,.005,4,16),
};
const ballMaterial=standard(0xde7830);
function mesh(parent,model,mat,x,y,z) {
  const m=new THREE.Mesh(model,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function joint(parent,name,x=0,y=0,z=0){
  const pivot=new THREE.Group();pivot.name=name;pivot.position.set(x,y,z);parent.add(pivot);return pivot;
}
function player(parent,i) {
  const g=joint(parent,'chester-court-baller-'+(i+1));
  const spine=joint(g,'court-spine',0,.85);
  const shirt=mesh(spine,geometry.body,jersey[i],0,.335,0);
  shirt.name='chester-court-shirt';
  mesh(spine,geometry.neck,skin[i],0,.67,0);
  const crown=joint(spine,'court-head',0,.775);
  mesh(crown,geometry.sculpt,skin[i],0,0,0).name='court-sculpted-head';
  const baseHair = joint(crown,'court-natural-hair');
  mesh(baseHair,geometry.fade,hairPaint[i%3],0,.014,-.009);
  const detail=joint(crown,'court-near-facial-detail');
  mesh(detail,geometry.features,facePaint,0,0,0);
  for(const s of [-1,1]) mesh(detail,geometry.ear,skin[i],s*.096,-.017,-.018);
  const details=[detail];
  if(i%3!==0){
    const coils=mesh(baseHair,geometry.coil,hairPaint[i%3],0,.016,-.012);
    details.push(coils);
  }
  mesh(g,geometry.pelvis,shorts,0,.84,0);
  const arms=[], elbows=[], wrists=[], legs=[], knees=[], ankles=[], kicks=[];
  for(const s of [-1,1]){
    const leg=joint(g,'court-hip',s*.098,.81);
    mesh(leg,geometry.thigh,shorts,0,0,0);
    const knee=joint(leg,'court-knee',0,-.35);
    mesh(knee,geometry.calf,skin[i],0,0,0);
    const ankle=joint(knee,'court-ankle',0,-.36);
    const shoe=mesh(ankle,geometry.shoe,shoes,0,-.044,.04);
    shoe.name='chester-court-sneaker';kicks.push(shoe);
    mesh(ankle,geometry.sole,rubber,0,-.077,.041);
    const arm=joint(spine,'court-shoulder',s*.202,.53);
    mesh(arm,geometry.upperArm,skin[i],0,0,0);
    const elbow=joint(arm,'court-elbow',0,-.234);
    mesh(elbow,geometry.forearm,skin[i],0,0,0);
    const wrist=joint(elbow,'court-wrist',0,-.22);
    mesh(wrist,geometry.palm,skin[i],0,0,0);
    details.push(mesh(wrist,geometry.fingers,skin[i],0,0,0));
    arms.push(arm);elbows.push(elbow);wrists.push(wrist);legs.push(leg);knees.push(knee);ankles.push(ankle);
  }
  return {g,spine,crown,arms,elbows,wrists,legs,knees,ankles,shirt,kicks,details,baseHair,travel:0,lastX:null,lastZ:null,originalShirt:jersey[i]};
}

// The pose is visual only. Displacement, possession and release are owned by
// the match; pauses and check-ball teleports never accumulate fake strides.
export function courtJointPose({phase=0,pace=0,owner=false,charge=0,release=0,crossover=0}={}) {
  const swing=Math.sin(phase)*pace;
  const leap=Math.sin(Math.PI*release);
  return {
    lift:leap*.36+Math.abs(swing)*.025-charge*.06,
    hinge:.10+pace*.14+charge*.22+crossover*.17,
    hip:[swing*.52-charge*.25-leap*.19,-swing*.52-charge*.25-leap*.17],
    knee:[Math.max(0,-swing)*.74+charge*.47+leap*.28,Math.max(0,swing)*.74+charge*.47+leap*.31],
    shoulders:owner?[-.42-swing*.21-crossover*.31,-.47-.29*Math.sin(phase)]:
      [-.22-swing*.52,-.18+swing*.52],
    elbows:owner?[-.82+.23*Math.cos(phase),-.59]:[-.24-Math.max(0,-swing)*.39,-.24-Math.max(0,swing)*.39],
    aim:Math.min(1,charge*.78+(release>0?1:0)),
  };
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
      bound.baseHair.visible=true;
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
    actor.baseHair.visible=!topper.visible&&!hair.visible;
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
    const timeDisplay=fmt(Math.floor(info.clock/60))+':'+fmt(info.clock%60);
    [fmt(info.home),timeDisplay,fmt(info.shot),fmt(info.away)].forEach((value,i)=>{
      ctx.fillStyle=i===2&&info.shot<=4?'#fc8467':'#ffd174';ctx.font='bold '+(i===1?62:79)+'px monospace';
      ctx.fillText(value,102+i*188,178);
    });
    screen.map.needsUpdate=true;
  };
}

export function mountChesterCourtLife(parent,{length,width,y}) {
  const root=new THREE.Group();root.name='chester-court-ambient-pickup';parent.add(root);
  const people=COURT_PALETTE.map((_,i)=>player(root,i));
  const ball=new THREE.Group();ball.name='chester-court-basketball';root.add(ball);
  mesh(ball,geometry.ball,ballMaterial,0,0,0);
  for(const ax of ['x','y','z'])mesh(ball,geometry.seam,rubber,0,0,0).rotation[ax]=Math.PI/2;
  const board=makeBoard(root,width,y);
  const outfit=makeCourtLook(root);
  let time=0,game=null;
  const grip=new THREE.Vector3(), center=new THREE.Vector3();
  const courtPlan={length,width};
  const project=(x,z)=>{
    const result=chesterCourtLocal(x,z,courtPlan);
    return [result.x,result.z];
  };
  function worldPoint(x,z,height=0){
    const [px,pz]=project(x,z);
    return parent.localToWorld(new THREE.Vector3(px,y+height,pz));
  }
  function update(delta,focus){
    if(focus){
      parent.getWorldPosition(center);
      if(Math.hypot(focus.x-center.x,focus.z-center.z)>95)return;
    }
    time+=Math.max(0,Math.min(.15,delta));
    const show=courtMotion(time,length/2-1.7);
    for(const [i,person] of people.entries()){
      const {g,spine,crown,arms,elbows,wrists,legs,knees,ankles,details}=person;
      const actor=game?.actors[i];
      g.visible=!!actor||(!game&&i<show.lineup.length);
      if(!g.visible){person.lastX=null;continue;}
      const target=actor?project(actor.x,actor.z):null;
      const pose=target?{x:target[0],z:target[1],yaw:actor.team==='home'?-Math.PI/2:Math.PI/2,stride:0}:show.lineup[i];
      const dx=person.lastX==null?0:pose.x-person.lastX;
      const dz=person.lastX==null?0:pose.z-person.lastZ;
      const step=Math.hypot(dx,dz);
      person.lastX=pose.x;person.lastZ=pose.z;
      const moving=step>.0005&&step<1.15;
      if(moving) person.travel+=step;
      const possession=game?.ball.ownerId===actor?.id && !!actor;
      const shot=game?.flight?.kind==='shot'&&game.flight.shooterId===actor?.id?game.flight:null;
      const charge=possession&&game.shot.active?Math.max(.18,game.shot.meter):0;
      const release=shot?Math.min(1,(shot.duration-shot.remaining)/.46):0;
      const crossover=possession&&actor.id===game.playerId&&['breaker','dribble'].includes(game.lastEvent?.kind)
        ? Math.max(0,(game.dribbleCooldown-.72)/.28):0;
      const pace=moving?Math.min(1,step/Math.max(1/60,delta)/3.9):0;
      const rhythm=moving?person.travel*6.7:time*8+i*.71;
      const motion=courtJointPose({phase:rhythm,pace,owner:possession||(!game&&i===0),charge,release:
        release||(!game&&i===0&&time%PERIOD>7.1&&time%PERIOD<7.8?(time%PERIOD-7.1)/.7:0),crossover});
      const facing=actor&&moving&&!motion.aim?Math.atan2(dx,dz):pose.yaw;
      const turn=Math.atan2(Math.sin(facing-g.rotation.y),Math.cos(facing-g.rotation.y));
      g.position.set(pose.x,y+motion.lift,pose.z);g.rotation.y+=turn*Math.max(0,Math.min(1,delta*13));
      spine.rotation.x=motion.hinge;spine.rotation.z=.022*Math.sin(time*2+i)+crossover*.19;
      crown.rotation.x=-motion.hinge*.55;crown.rotation.y=.041*Math.sin(time*1.2+i);
      for(let s=0;s<2;s++){
        legs[s].rotation.x=motion.hip[s];knees[s].rotation.x=motion.knee[s];
        ankles[s].rotation.x=-motion.hip[s]-.7*motion.knee[s];
        arms[s].rotation.z=(s===0?-1:1)*(.19-motion.aim*.14+crossover*.08);
        arms[s].rotation.x=THREE.MathUtils.lerp(motion.shoulders[s],-2.30,motion.aim);
        elbows[s].rotation.x=THREE.MathUtils.lerp(motion.elbows[s],-.43,motion.aim);
        wrists[s].rotation.x=-.11+.18*Math.cos(rhythm+(s*Math.PI))*(-1+motion.aim);
      }
      const close=!focus||Math.hypot(focus.x-parent.position.x-pose.x,focus.z-parent.position.z-pose.z)<=18;
      for(const node of details)node.visible=close;
    }
    if(game){
      const ownerIndex=game.actors.findIndex(actor=>actor.id===game.ball.ownerId);
      const owner=people[ownerIndex];
      const [x,z]=project(game.ball.x,game.ball.z);
      if(owner) {
        const pivot=owner.wrists[game.lastEvent?.kind==='breaker'&&game.dribbleCooldown>.86?0:1];
        pivot.getWorldPosition(grip);
        root.worldToLocal(grip);
        const carry=game.shot.active?1:.16+.84*Math.abs(Math.sin(time*7));
        ball.position.set(grip.x,y+.125+(Math.max(.25,grip.y-y)-.125)*carry,grip.z+.055);
      } else ball.position.set(x,y+Math.max(.125,game.ball.height??1.6),z);
    }else ball.position.set(show.ball.x,y+show.ball.y,show.ball.z);
    ball.rotation.x=time*5.4;
  }
  board(courtScoreboard(null));update(0);
  return {
    cameraFocus:{x:parent.position.x,z:parent.position.z},
    update,
    setLook(avatar){outfit.set(avatar);},
    chesterView(portrait=false){
      const controller=game?.actors.find(actor=>actor.id===game.playerId);
      if(!controller)return null;
      return chesterBaseline(worldPoint(controller.x,controller.z),worldPoint(0,-12.7,3.05),portrait);
    },
    setGame(next){
      game=next;
      const controller=game?.actors?.findIndex(actor=>actor.id===game.playerId) ?? -1;
      const lead=people[controller]||null;
      if(outfit.actor!==lead)outfit.wear(lead);
      board(courtScoreboard(game));
    },
  };
}
