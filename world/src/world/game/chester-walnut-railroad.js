import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';

// Authored compressed spur crosses the existing Saluda/West End collector.
// Tracks do not extend to the parallel Pine Avenue (x=-99).
export const WALNUT_CROSSING = Object.freeze({
  id:'walnut-street-railroad', x:-170, z:33, west:-235, east:-105,
  roadWidth:7.2, gauge:1.435, gateOffset:5.9, crossingY:.083, period:80,
});
const C=WALNUT_CROSSING;
const PHASES=Object.freeze({ warning:21, lowering:25, freight:28, raising:51, open:54 });
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const phase=(v,n)=>((v%n)+n)%n;

/** A pure game-clock sample; lights alternate, with no use of wall-clock time. */
/** The compressed authored spur is a shuttle, not a surveyed through line.
 * Keep every unit on the existing rail at both turnarounds. An alternating
 * move direction models a yard pull/push without teleporting the consist. */
const CAR_SPACING=10.6;
const eastEngine=C.east-6;
const westEngine=count=>C.west+7+(count-1)*CAR_SPACING;
const ease=t=>t*t*(3-2*t);
export function walnutRailroadState(seconds,{mobile=false}={}){
  const elapsed=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const t=phase(elapsed,C.period);
  const periodIndex=Math.floor(elapsed/C.period);
  const hazardous=t>=PHASES.warning&&t<PHASES.open;
  const stage=t<PHASES.warning||t>=PHASES.open?'open':t<PHASES.lowering?'warning':
    t<PHASES.freight?'lowering':t<PHASES.raising?'freight':'raising';
  const lowering=stage==='lowering'?clamp((t-PHASES.lowering)/(PHASES.freight-PHASES.lowering),0,1):0;
  const raising=stage==='raising'?clamp((PHASES.open-t)/(PHASES.open-PHASES.raising),0,1):0;
  const down=stage==='freight'?1:lowering||raising;
  // Park the whole consist clear of the crossing when the gates are open.
  // Its geometry stays in the scene and eases into motion in alternating
  // directions, rather than deleting an entire car at a rail endpoint.
  const count=mobile?3:4, direction=periodIndex%2===0?1:-1;
  const progress=ease(clamp((t-PHASES.freight)/(PHASES.raising-PHASES.freight),0,1));
  const west=westEngine(count), east=eastEngine;
  const engineX=west+(east-west)*(direction>0?progress:1-progress);
  const carXs=Array.from({length:count},(_,i)=>engineX-i*CAR_SPACING);
  const leadX=stage==='freight'?engineX:null;
  return {stage,down,blocked:down>=.53,secondsIntoCycle:t,elapsedSeconds:elapsed,leadX,carXs,direction,
    lamp:hazardous?Math.floor((t-PHASES.warning)*2.4)%2:null,
    bell:hazardous?periodIndex*100+Math.floor((t-PHASES.warning)*2):null};
}
const geo=new THREE.BoxGeometry(1,1,1);
const wheelGeo=new THREE.CylinderGeometry(.42,.42,.23,10,1);
wheelGeo.rotateX(Math.PI/2);
const sphere=new THREE.SphereGeometry(1,12,8);
const standard=(color,roughness=.72,metalness=.12,emissive=null)=>new THREE.MeshStandardMaterial({
  color,roughness,metalness,...(emissive?{emissive,emissiveIntensity:.95}:{}),
});
function batch(target,name,items,material,geometry=geo){
  if(!items.length)return;
  const mesh=new THREE.InstancedMesh(geometry,material,items.length);
  mesh.name=name;
  const dummy=new THREE.Object3D();
  for(const [i,[x,y,z,w,h,d,yaw=0,roll=0]] of items.entries()){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,roll);
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.computeBoundingSphere();
  target.add(mesh);
}
function signed(group,name,copy,x,y,z,w,h,yaw,bg='#21262b'){
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(copy,{bg,fg:'#fff5d7',width:512,height:120}));
  plate.name=name;plate.position.set(x,y,z);plate.rotation.y=yaw;group.add(plate);
}

export function buildWalnutRailroad({mobile=false}={}){
  const root=new THREE.Group();root.name=C.id;
  const metal=standard('#697174',.46,.56), dark=standard('#343637',.72,.23);
  const wood=standard('#514839',.96,.04), ballast=standard('#777264',.97,.04);
  const concrete=standard('#929387',.92,.05), white=standard('#f8eed7',.68,.02);
  const red=standard('#c62627',.62,.04), brass=standard('#cc9c53',.73,.2);
  const darkGlass=standard('#254452',.32,.57), electric=standard('#ffeabd',.4,.15,'#ffd87e');
  const trainDark=standard('#292b2d',.83,.3), trainTrim=standard('#cb9e50',.5,.3);
  const clearings=[
    {minX:C.west-1,maxX:C.east+1,minZ:C.z-2.7,maxZ:C.z+2.7},
    {minX:C.x-6,maxX:C.x+6,minZ:C.z-8,maxZ:C.z+8},
  ];
  const length=C.east-C.west;
  const mid=(C.west+C.east)/2;
  // Railheads remain slightly above the paved crossing (no new ground/collision).
  // The road gauge area uses flush paving panels instead of exposed sleepers.
  batch(root,'walnut-ballast-bed',[[mid,.012,C.z,length,.046,3.2]],ballast);
  batch(root,'walnut-recessed-crossing-panels',[
    [C.x,C.crossingY-.019,C.z,C.roadWidth+1.1,.038,2.35],
  ],concrete);
  // Dark, recessed flangeways mark both rails visibly through the pavement.
  // Long uninterrupted steel heads below remain the same continuous pieces;
  // no new ground surface, collider, road, or rail branch is introduced.
  batch(root,'walnut-crossing-flangeways',[-1,1].map(side=>[
    C.x,C.crossingY+.003,C.z+side*(C.gauge/2-.085),C.roadWidth+1.1,.006,.072,
  ]),dark);
  const ties=[];
  for(let x=C.west+.35;x<C.east;x+=mobile?.77:.58){
    if(Math.abs(x-C.x)<C.roadWidth/2+.45)continue;
    ties.push([x,.044,C.z,.19,.041,2.31]);
  }
  batch(root,'walnut-wood-sleepers',ties,wood);
  batch(root,'walnut-double-steel-rails',[-1,1].flatMap(s=>[
    [mid,.068,C.z+s*C.gauge/2,length,.065,.086],
    [mid,.101,C.z+s*C.gauge/2,length,.029,.063],
  ]),metal);
  const colliders=[], gates=[], lights=[];
  const barrierBoxes=[];
  for(const side of [-1,1]){
    // Each right-running approach receives its own mast and striped arm.
    const x=C.x-side*(C.roadWidth/2+.48), z=C.z+side*C.gateOffset;
    const signal=new THREE.Group();signal.name='walnut-crossing-signal-'+side;
    signal.position.set(x,0,z);root.add(signal);
    batch(signal,'walnut-signal-footing',[[0,.065,0,.64,.13,.6]],concrete);
    batch(signal,'walnut-silver-signal-mast',[[0,1.54,0,.135,3.08,.135]],metal);
    batch(signal,'walnut-signal-bell-cap',[[0,2.92,0,.23,.18,.23]],brass);
    batch(signal,'walnut-crossbuck',[
      [0,2.62,0,1.24,.13,.068,0,.7],[0,2.62,.029,1.24,.13,.068,0,-.7],
    ],white);
    batch(signal,'walnut-light-housings',[-.29,.29].flatMap(k=>[
      [k,2.11,side*.075,.27,.27,.13],[k,2.235,side*.145,.28,.055,.19],
    ]),dark);
    const lenses=[-.29,.29].map((dx,i)=>{
      const m=new THREE.Mesh(sphere,new THREE.MeshStandardMaterial({
        color:'#5a100f',emissive:'#ff2116',emissiveIntensity:0,roughness:.32,
      }));
      m.name='walnut-signal-lamp-'+i;
      m.scale.set(.111,.111,.047);m.position.set(dx,2.11,side*.152);signal.add(m);
      return m;
    });
    lights.push(lenses);
    signed(signal,'walnut-street-crossing-sign','WALNUT ST · RAIL CROSSING',0,3.24,side*.055,1.85,.31,
      side===1?0:Math.PI);
    const arm=new THREE.Group();
    arm.name='walnut-animated-arm-'+side;arm.position.set(0,1.07,0);signal.add(arm);
    batch(arm,'walnut-gate-base',[[side*1.91,0,0,3.82,.126,.112]],white);
    batch(arm,'walnut-gate-red-reflectors',Array.from({length:7},(_,i)=>[side*(.32+i*.51),0,0,.23,.132,.12]),red);
    gates.push({arm,side});
    colliders.push({minX:x-.27,maxX:x+.27,minZ:z-.26,maxZ:z+.26,minY:0,maxY:3.08,
      tag:'walnut-railroad-signal-mast'});
    barrierBoxes.push({minX:C.x-C.roadWidth/2,maxX:C.x+C.roadWidth/2,minZ:z-.21,maxZ:z+.21,minY:0,maxY:1.5,
      side,tag:'walnut-closed-crossing-gate'});
  }
  const units=[];
  const paint=['#3c675f','#926145','#447289','#aa8751'];
  const unitCount=mobile?3:4;
  for(let i=0;i<unitCount;i++){
    const engine=i===0;
    const car=new THREE.Group();car.name=engine?'walnut-freight-locomotive':'walnut-freight-car-'+i;
    root.add(car);
    const skin=standard(paint[i],.67,.32);
    const len=engine?10.2:9.2;
    // Align the visible tread with the authored 1.435 m gauge and rail top.
    const wheelY=.4555, wheelZ=-(C.gauge/2+.04);
    const struts=[-3.4,-2.3,2.3,3.4].map(x=>[x,wheelY,wheelZ]);
    const wheels=struts.flatMap(([x,y,z])=>[[x,y,z,1,1,1],[x,y,-z,1,1,1]]);
    batch(car,'walnut-freight-wheels',wheels,trainDark,wheelGeo);
    batch(car,'walnut-undercarriage',[[0,.68,0,len,.28,2.06],
      [-len/2-.18,.79,0,.55,.22,.24],[len/2+.18,.79,0,.55,.22,.24]],trainDark);
    if(engine){
      batch(car,'walnut-locomotive-hood-and-cab',[
        [1.4,1.48,0,6.7,1.35,1.92],[-2.14,1.96,0,2.55,2.34,2.17],
        [-2.14,3.17,0,2.72,.12,2.32],[4.84,1.37,0,.44,1.25,2.08],
      ],skin);
      batch(car,'walnut-locomotive-glass',[
        [-2.1,2.56,.1+1,.94,.51,.037],[-2.1,2.56,-.1-1,.94,.51,.037],
        [-.86,2.52,-.52,.025,.59,.6],[-.86,2.52,.52,.025,.59,.6],
      ],darkGlass);
      batch(car,'walnut-locomotive-trim',[
        [1.3,1.09,0,8.77,.16,1.95],[1.5,1.48,0,6.45,.069,1.94],
      ],trainTrim);
      batch(car,'walnut-locomotive-headlights',[[5.09,1.78,-.47,.06,.12,.19],[5.09,1.78,.47,.06,.12,.19]],electric);
    }else{
      batch(car,'walnut-freight-body',[[0,1.75,0,len-.34,1.84,2.15],[0,2.72,0,len-.19,.10,2.23]],skin);
      const ribs=[];
      for(const step of mobile?[-2.95,-1.49,0,1.49,2.95]:[-3.25,-2.60,-1.95,-1.30,-.65,0,.65,1.30,1.95,2.60,3.25]){
        for(const z of [-1.083,1.083])ribs.push([step,1.73,z,.048,1.76,.045]);
      }
      batch(car,'walnut-boxcar-metal-ribs',ribs,metal);
      batch(car,'walnut-boxcar-door-channel',[[0,.99,0,3.53,.059,2.19],[0,2.53,0,3.53,.059,2.19]],trainDark);
    }
    units.push({car,len,index:i,position:null});
  }
  let elapsed=0,snapshot=walnutRailroadState(0,{mobile}),heardBell=null,blockedVehicle=null;
  function sample(delta,context={}){
    elapsed+=Number.isFinite(delta)?Math.max(0,delta):0;
    snapshot=walnutRailroadState(elapsed,{mobile});
    blockedVehicle=context.vehicle??context.player??null;
    for(const {arm,side} of gates)arm.rotation.z=side*(1-snapshot.down)*Math.PI*.48;
    for(const pair of lights)pair.forEach((mesh,i)=>{
      const lit=snapshot.lamp===i;
      mesh.material.emissiveIntensity=lit?4.1:0;
      mesh.material.color.set(lit?'#e53626':'#5a100f');
    });
    for(const u of units){
      u.position=snapshot.carXs[u.index];
      u.car.position.set(u.position,.08,C.z);
    }
    if(snapshot.bell!==null&&snapshot.bell!==heardBell){
      heardBell=snapshot.bell;
      const distance=blockedVehicle?Math.hypot(blockedVehicle.x-C.x,blockedVehicle.z-C.z):Infinity;
      const gain=clamp((94-distance)/82,0,1);
      if(gain>0)context.onBell?.({x:C.x,z:C.z,gain,phase:snapshot.stage});
    }
    return snapshot;
  }
  function obstacleBoxes(){
    const boxes=[];
    if(snapshot.blocked){
      for(const {side,...box} of barrierBoxes){
        // Don't trap a vehicle already across the approach bar: leave its
        // nearer exit open until the vehicle clears it. The train remains solid.
        const inside=blockedVehicle&&Math.abs(blockedVehicle.x-C.x)<C.roadWidth/2+1
          &&Math.abs(blockedVehicle.z-C.z)<C.gateOffset+.28;
        const exitSide=inside?Math.sign(blockedVehicle.z-C.z):0;
        if(exitSide!==side)boxes.push(box);
      }
    }
    for(const {position,len} of units){
      // As before, dynamic road authority is confined to the active crossing.
      // Parked yard ends are outside the tested road corridor.
      if(snapshot.stage!=='freight'||Math.abs(position-C.x)>len/2+C.roadWidth/2+2)continue;
      boxes.push({minX:position-len/2,maxX:position+len/2,minZ:C.z-1.11,maxZ:C.z+1.11,minY:0,maxY:3.58,
        tag:'walnut-moving-freight'});
    }
    return boxes;
  }
  sample(0);
  return {root,clearings,colliders,update:sample,obstacleBoxes,snapshot:()=>({...snapshot,carXs:[...snapshot.carXs]})};
}
