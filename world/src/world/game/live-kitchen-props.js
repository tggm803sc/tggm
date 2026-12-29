/**
 * Procedural, render-only companion for a kitchen performance. The controller
 * owns locomotion, seating, state, recipes and saves; this module only poses
 * props at authored fixture points. Nothing is added to the room when idle.
 */
import {
  BoxGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PointLight, SphereGeometry, TorusGeometry, Vector3,
} from 'three';

const tuple = (...values) => Object.freeze(values);
export const CHESTER_LIVE_KITCHEN_FIXTURES = Object.freeze({
  fridge: Object.freeze({ at:tuple(8.5,0,2), heading:-Math.PI/2, width:.7, depth:.7, height:1.9 }),
  cabinet: Object.freeze({ at:tuple(6.80,.12,6.53), heading:Math.PI, width:.59, depth:.61, height:.78 }),
  prep: tuple(6.82,.982,6.46),
  stove: tuple(7.16,1.019,6.37),
  plating: tuple(7.80,.982,6.42),
  table: tuple(6,.745,4.7),
  sink: tuple(6.35,.822,6.50),
});
const CLAMP = (v,lo=0,hi=1) => Math.min(hi,Math.max(lo,Number(v)||0));
const EASE = v => { const n=CLAMP(v);return n*n*(3-2*n); };
const FRIDGE = new Set(['fridge-open','fridge-reach','fridge-close']);
const BOARD = new Set(['prep','to-stove','cook','plate']);
const PLATE = new Set(['plate','to-table','sit','to-sink','clean']);
const movement = new Set(['fridge-close','to-counter','to-stove','to-table','to-sink']);

function point(value,fallback) {
  if(Array.isArray(value)&&value.length>=3&&value.slice(0,3).every(Number.isFinite)) return value.slice(0,3);
  if([value?.x,value?.y,value?.z].every(Number.isFinite)) return [value.x,value.y,value.z];
  return fallback.slice(0,3);
}

const mat = (color, extras={}) => new MeshStandardMaterial({color,roughness:.71,...extras});
function part(root,geometry,material,name,x=0,y=0,z=0) {
  const m=new Mesh(geometry,material);
  m.name=name;
  m.position.set(x,y,z);
  root.add(m);
  return m;
}
const box=(root,material,name,w,h,d,x,y,z)=>part(root,new BoxGeometry(w,h,d),material,name,x,y,z);
const cylinder=(root,material,name,top,bottom,h,x,y,z,n=10)=>
  part(root,new CylinderGeometry(top,bottom,h,n),material,name,x,y,z);
const sphere=(root,material,name,r,x,y,z)=>
  part(root,new SphereGeometry(r,8,6),material,name,x,y,z);
function group(root,name,pos=[0,0,0]) {
  const g=new Group();g.name=name;g.position.set(...pos);root.add(g);return g;
}

function makeStock(root,m,low) {
  const carton=group(root,'kitchen-fridge-milk',[-.174,0,-.045]);
  box(carton,m.white,'milk-carton',.100,.188,.078,0,.092,0);
  box(carton,m.blue,'milk-carton-label',.095,.083,.083,0,.091,0);
  cylinder(carton,m.blue,'milk-cap',.014,.018,.017,.01,.189,0,8);
  const eggs=group(root,'kitchen-fridge-eggs',[.101,0,.018]);
  box(eggs,m.cardboard,'egg-case',.159,.020,.098,0,.011,0);
  for(const i of low?[0,1,2]:[0,1,2,3,4,5]){
    const egg=sphere(eggs,m.egg,'egg-shell',.020,(i%3-1)*.044,.034,Math.floor(i/3)*.045-.023);
    egg.scale.y=1.27;
  }
  const produce=group(root,'kitchen-fridge-produce',[.046,-.318,-.031]);
  box(produce,m.olive,'produce-tray',.200,.038,.12,0,.018,0);
  for(const [i,x] of [-.062,0,.064].entries()){
    const vegetable=sphere(produce,i===1?m.red:m.green,'refrigerated-produce',.036,x,.054,0);
    vegetable.scale.set(1,.81,.93);
  }
  const wrapped=group(root,'kitchen-fridge-meat',[-.140,-.315,.016]);
  box(wrapped,m.white,'butcher-tray',.13,.018,.087,0,.011,0);
  box(wrapped,m.meat,'butcher-paper-package',.105,.038,.071,0,.029,0);
  return {carton,eggs,produce,wrapped};
}

function refrigerator(effect,spec,m,low) {
  const {at,heading,width:w,depth:d,height:h}=spec;
  const out=group(effect,'tgg-live-kitchen-fridge',at);out.rotation.y=heading;
  const shell=.035,front=d/2-.040;
  const chilled=mat('#fff0ce',{roughness:.60,emissive:'#ffcb8b',emissiveIntensity:.19});
  box(out,m.steel,'refrigerator-side-left',shell,h,d,-w/2+shell/2,h/2,0);
  box(out,m.steel,'refrigerator-side-right',shell,h,d,w/2-shell/2,h/2,0);
  box(out,m.steel,'refrigerator-top',w,.044,d,0,h-.022,0);
  box(out,m.steel,'refrigerator-base',w,.09,d,0,.045,0);
  box(out,chilled,'refrigerator-liner-back',w-2*shell,h-.12,.030,0,h/2,-d/2+.026);
  box(out,chilled,'refrigerator-liner-left',.014,h-.10,d*.84,-w/2+.04,h/2,-.025);
  box(out,chilled,'refrigerator-liner-right',.014,h-.10,d*.84,w/2-.04,h/2,-.025);
  for(const y of [.29,.59,.925,1.21,1.39]){
    box(out,m.shelf,'fridge-shelf',w-.10,.018,d*.78,0,h/1.9*y,-d*.054);
  }
  const stock=makeStock(group(out,'refrigerator-stock',[0,h/1.9*.939,0]),m,low);
  const lamp=box(out,m.light,'warm-fridge-diffuser',.16,.022,.072,0,h*.706,d*.135);
  let practical=null;
  if(!low){
    practical=new PointLight('#ffc47e',0,2,2);practical.name='warm-fridge-practical';
    practical.position.set(.03,h*.66,d*.09);out.add(practical);
  }
  const door=group(out,'tgg-live-fridge-door',[w*.48,0,front]);
  box(door,m.steel,'refrigerator-main-door',w*.963,h*.672,.049,-w*.48,h*.346,.018);
  box(door,m.white,'refrigerator-door-liner',w*.879,h*.624,.022,-w*.48,h*.346,-.015);
  box(door,m.dark,'refrigerator-gasket',w*.901,.024,.022,-w*.48,h*.656,-.023);
  box(door,m.chrome,'refrigerator-long-pull',.036,h*.344,.045,-w*.823,h*.344,.053);
  box(door,m.white,'refrigerator-door-rack',w*.694,.068,.091,-w*.48,h*.221,-.058);
  box(out,m.steel,'refrigerator-upper-door',w*.972,h*.294,.049,0,h*.843,front+.018);
  box(out,m.chrome,'refrigerator-upper-pull',.034,h*.158,.043,-w*.343,h*.84,front+.053);
  return {out,door,lamp,practical,stock};
}

function cupboard(effect,spec,m) {
  const {at,heading,width:w,depth:d,height:h}=spec;
  const out=group(effect,'tgg-live-kitchen-cabinet',at);out.rotation.y=heading;
  const front=d/2-.012;
  box(out,m.wood,'pantry-case-back',w,h,.035,0,h/2,-d/2+.020);
  for(const sign of [-1,1])box(out,m.wood,'pantry-side',.03,h,d,sign*(w/2-.016),h/2,0);
  for(const y of [.022,h*.44,h-.020])box(out,m.wood,'pantry-shelf',w-.058,.03,d-.028,0,y,0);
  box(out,m.cardboard,'dry-pasta-box',.088,.18,.10,-.155,.438,.029);
  cylinder(out,m.olive,'oil-bottle',.021,.026,.16,.094,.446,.024,8);
  cylinder(out,m.chrome,'oil-cap',.013,.013,.022,.094,.534,.024,8);
  const hinge=group(out,'tgg-live-cabinet-door',[-w*.492,0,front]);
  box(hinge,m.sage,'shaker-panel',w*.976,h*.971,.026,w*.49,h*.50,.016);
  box(hinge,m.olive,'shaker-inset',w*.76,h*.758,.013,w*.492,h*.5,.031);
  box(hinge,m.chrome,'cabinet-pull',.16,.025,.045,w*.682,h*.82,.050);
  return {out,hinge};
}

function makeFood(root,recipe,m,low) {
  const id=String(typeof recipe==='object'?(recipe.id||recipe.name||recipe.label||''):recipe||'').toLowerCase();
  const pieces=group(root,'tgg-kitchen-food');
  const egg=(x,z)=>{
    const white=sphere(pieces,m.egg,'cooked-egg-white',.069,x,.012,z);
    white.scale.set(1,.20,.78);
    const yolk=sphere(pieces,m.gold,'cooked-egg-yolk',.026,x-.008,.020,z);
    yolk.scale.y=.42;
  };
  if(id.includes('steak')){
    const steak=sphere(pieces,m.seared,'grilled-steak',.099,0,.027,-.018);
    steak.scale.set(1,.30,.74);
    for(const z of [-.050,-.020,.016])box(pieces,m.dark,'steak-grill-mark',.099,.003,.006,.008,.053,z);
    for(const loc of [-.067,.065])cylinder(pieces,m.green,'grilled-side',.022,.022,.066,loc,.016,.062,7).rotation.z=Math.PI/2;
  }else if(id.includes('pasta')){
    for(let i=0;i<(low?6:10);i++){
      const twist=part(pieces,new TorusGeometry(.026,.0045,4,12,Math.PI*1.64),i%4===0?m.red:m.gold,'pasta-strand',
        Math.sin(i*2.399)*.054,.012+(i%3)*.007,Math.cos(i*2.399)*.050);
      twist.rotation.set(Math.PI/2,i*.41,0);
    }
  }else if(id.includes('pancake')){
    for(let i=0;i<3;i++)cylinder(pieces,i===2?m.seared:m.gold,'pancake',.085,.088,.013,0,.009+i*.011,0,14);
    box(pieces,m.egg,'pancake-butter-pat',.030,.009,.028,.012,.047,.02);
  }else{
    egg(-.040,-.026);
    for(let i=0;i<3;i++){
      const strip=box(pieces,i===1?m.meat:m.seared,'cooked-bacon-strip',.095,.012,.021,.040,.012,.027+i*.024);
      strip.rotation.y=-.18-(i%2)*.18;
    }
  }
  return pieces;
}

function prepStation(effect,at,m) {
  const station=group(effect,'tgg-kitchen-prep',at);
  box(station,m.wood,'wooden-cutting-board',.37,.026,.27,0,.018,0);
  box(station,m.dark,'cutting-board-groove',.305,.002,.005,0,.032,-.105);
  const knife=group(station,'tgg-kitchen-chef-knife');
  box(knife,m.chrome,'knife-blade',.165,.031,.005,.046,0,0);
  box(knife,m.dark,'knife-handle',.095,.020,.023,-.078,.006,0);
  const prepFood=group(station,'tgg-kitchen-cut-produce',[.059,.044,-.024]);
  const whole=sphere(prepFood,m.red,'whole-cutting-produce',.044,-.028,0,.007);
  whole.scale.set(1,.82,.9);
  const chopped=group(prepFood,'chopped-produce');
  for(let i=0;i<6;i++)box(chopped,i%3?m.red:m.green,'cut-vegetable',.023,.018,.023,
    Math.sin(i*2.2)*.045,-.02,Math.cos(i*2.2)*.048);
  return {station,knife,whole,chopped};
}

function cookware(effect,m,low) {
  const pan=group(effect,'tgg-kitchen-skillet');
  cylinder(pan,m.dark,'skillet-base',.138,.125,.022,0,.012,0,low?12:18);
  const lip=part(pan,new TorusGeometry(.135,.010,6,low?12:18),m.cast,'skillet-rim',0,.037,0);
  lip.rotation.x=-Math.PI/2;
  const handle=box(pan,m.cast,'skillet-handle',.036,.023,.168,0,.041,-.212);
  handle.rotation.x=-.065;
  return pan;
}

function ceramicPlate(effect,m,low) {
  const dish=group(effect,'tgg-kitchen-ceramic-plate');
  cylinder(dish,m.white,'ceramic-plate',.129,.102,.016,0,.014,0,low?14:22);
  const rim=part(dish,new TorusGeometry(.111,.008,5,low?14:22),m.white,'ceramic-glazed-rim',0,.021,0);
  rim.rotation.x=-Math.PI/2;
  const fork=group(dish,'tgg-kitchen-plate-fork',[.103,.031,.014]);fork.rotation.y=.49;
  box(fork,m.chrome,'fork-handle',.013,.008,.097,0,0,-.006);
  box(fork,m.chrome,'fork-shoulders',.028,.008,.022,0,0,.046);
  for(let i=0;i<4;i++)box(fork,m.chrome,'fork-tine',.004,.005,.023,(i-1.5)*.007,0,.065);
  const knife=group(dish,'tgg-kitchen-plate-knife',[-.094,.029,.014]);knife.rotation.y=-.23;
  box(knife,m.chrome,'table-knife-blade',.017,.006,.075,0,0,.027);
  box(knife,m.dark,'table-knife-handle',.018,.010,.063,0,0,-.034);
  const grime=group(dish,'dirty-plate-crumbs');
  for(let i=0;i<3;i++)sphere(grime,m.seared,'plate-crumb',.007,Math.sin(i*2.1)*.039,.028,Math.cos(i*2.1)*.045);
  return {dish,fork,knife,grime};
}

function hideMatches(root,predicate){
  const prior=[];
  if(typeof predicate!=='function')return prior;
  // The existing Chester models are flat children of the interior root.
  // Only toggle matching leaf meshes; remember authored visibility exactly.
  root.traverse(n=>{if(n.isMesh&&predicate(n)){prior.push([n,n.visible]);n.visible=false;}});
  return prior;
}
const near=(value,target,tol=.034)=>Math.abs(value-target)<=tol;
const existingFridge=(n)=>{
  const {x,y,z}=n.position;
  return n.name==='tgg-kitchen-closed-fridge'||n.name==='fridge-door'&&near(x,8.135)&&near(z,2)
    ||near(x,8.5)&&near(y,.95)&&near(z,2)&&near(n.geometry.parameters?.height,1.9)
    ||x>=8.081&&x<=8.12&&((near(z,1.76)&&[.65,1.61].some(a=>near(y,a,.01)))
      ||(near(z,2.16)&&y>=1.50&&y<=1.58));
};
const existingCupboard=(n)=>{
  const {x,y,z}=n.position;
  return n.name==='tgg-kitchen-closed-cabinet'||n.name==='kitchen-cabinet'&&near(x,6.8)&&near(z,6.52)
    ||x>6.52&&x<7.08&&y>.06&&y<.88&&z>6.15&&z<6.22;
};

/** Independent, disposable manual refrigerator use. Reuses the cooking
 * model's existing safe stock/hinge, never creates a meal receipt or new
 * furniture, and never hides anything but the authored closed assembly. */
export function createManualFamilyFridge({root,low=true}={}){
  if(!root?.isObject3D)return null;
  let mounted=null,target=0,open=0;
  function mount(){
    const closed=root.getObjectByName('tgg-kitchen-closed-fridge');
    if(!closed?.isMesh||!closed.visible)return false;
    const effect=group(root,'tgg-manual-family-fridge');
    const materials={
      steel:mat('#aab2b4',{roughness:.35,metalness:.58}),chrome:mat('#c6c9c7',{roughness:.32,metalness:.68}),
      white:mat('#e8e8d0',{roughness:.31}),dark:mat('#161d20'),blue:mat('#365b92'),
      egg:mat('#fff0ca'),cardboard:mat('#b49b6a'),green:mat('#53723a'),red:mat('#ac3823'),
      meat:mat('#a35949'),olive:mat('#66735c'),shelf:mat('#d4dfd6',{roughness:.38}),
      light:new MeshBasicMaterial({color:'#f4c47e'}),
    };
    const fridge=refrigerator(effect,CHESTER_LIVE_KITCHEN_FIXTURES.fridge,materials,low);
    mounted={closed,visible:closed.visible,effect,fridge,materials};
    closed.visible=false;
    fridge.lamp.visible=false;
    return true;
  }
  function dispose(){
    if(!mounted){target=open=0;return;}
    const {closed,visible,effect,materials}=mounted;
    closed.visible=visible;
    const geos=new Set(),mats=new Set(Object.values(materials));
    effect.traverse(node=>{if(node.geometry)geos.add(node.geometry);if(node.material)mats.add(node.material);});
    effect.removeFromParent();
    geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
    mounted=null;target=open=0;
  }
  return {
    toggle(){
      if(target){target=0;return true;}
      if(!mounted&&!mount())return false;
      target=1;return true;
    },
    update(dt,{near=true,instant=false}={}){
      if(!mounted)return;
      if(!near)target=0;
      const step=instant?1:Math.min(1,Math.max(0,Number(dt)||0)/.55);
      open=target?Math.min(1,open+step):Math.max(0,open-step);
      const t=EASE(open);
      mounted.fridge.door.rotation.y=1.45*t;
      mounted.fridge.lamp.visible=t>.075;
      if(mounted.fridge.practical)mounted.fridge.practical.intensity=2.3*t;
      if(!open&&!target)dispose();
    },
    snapshot(){
      let leafDraws=0;
      mounted?.effect.traverseVisible(node=>{if(node.isMesh)leafDraws++;});
      return {active:!!mounted,targetOpen:!!target,open:EASE(open),stocked:!!mounted,leafDraws};
    },
    dispose,
  };
}

export function createLiveKitchenProps({root,fixtures={},mobile=false,low=mobile,audio=null}={}) {
  if(!root?.isObject3D)return null;
  fixtures=fixtures||{};
  const base=CHESTER_LIVE_KITCHEN_FIXTURES;
  const coord=(key,alt)=>point(fixtures.points?.[key]??fixtures[key],alt);
  const fixture=(key)=>{
    const raw=fixtures.appliances?.[key]??fixtures[key];
    if(!raw?.at)return {...base[key]};
    const parsed={...base[key],...raw,at:point(raw.at,base[key].at)};
    for(const dim of ['width','depth','height'])parsed[dim]=Math.max(.2,Math.min(2.5,Number(parsed[dim])||base[key][dim]));
    parsed.heading=Number(parsed.heading)||0;
    return parsed;
  };
  const fridgeSpec=fixture('fridge'),cabinetSpec=fixture('cabinet');
  const prep=coord('prep',base.prep),stove=coord('stove',base.stove);
  const plating=coord('plating',base.plating),table=coord('table',base.table),sink=coord('sink',base.sink);
  const findFridge=fixtures.existingFridge??(fridgeSpec.at===base.fridge.at?existingFridge:null);
  const findCabinet=fixtures.existingCabinet??(cabinetSpec.at===base.cabinet.at?existingCupboard:null);
  const handLocal=new Vector3(), a=new Vector3(), b=new Vector3(), dust=new Object3D();
  let setup=null,oldFridge=[],oldCabinet=[],fridgeMasked=false,cabinetMasked=false,previous='',audioAt=-Infinity,last=null;

  function start(recipe) {
    const effect=group(root,'tgg-live-kitchen-performance');
    const m={
      steel:mat('#aab2b4',{roughness:.35,metalness:.58}), chrome:mat('#c6c9c7',{roughness:.32,metalness:.68}),
      white:mat('#e8e8d0',{roughness:.31}), dark:mat('#161d20'), cast:mat('#383637',{metalness:.52,roughness:.65}),
      blue:mat('#365b92'), egg:mat('#fff0ca'), gold:mat('#f2ae32'), cardboard:mat('#b49b6a'),
      green:mat('#53723a'), red:mat('#ac3823'), meat:mat('#a35949'), seared:mat('#75412b'),
      olive:mat('#66735c'), sage:mat('#526357'), wood:mat('#815b42'),
      light:new MeshBasicMaterial({color:'#f4c47e'}),
    };
    const fridge=refrigerator(effect,fridgeSpec,m,low),cabinet=cupboard(effect,cabinetSpec,m);
    const board=prepStation(effect,prep,m),pan=cookware(effect,m,low),plate=ceramicPlate(effect,m,low);
    const food=makeFood(effect,recipe,m,low);
    const bag=group(effect,'tgg-kitchen-carried-ingredients');
    box(bag,m.cardboard,'ingredient-paper-tray',.144,.032,.097,0,.019,0);
    sphere(bag,m.egg,'carried-egg',.026,-.043,.05,0).scale.y=1.27;
    sphere(bag,m.red,'carried-produce',.028,.012,.052,0);
    box(bag,m.meat,'carried-pack',.044,.037,.057,.047,.042,0);
    const heatMat=new MeshStandardMaterial({color:'#d35d20',emissive:'#ff4215',emissiveIntensity:1.4,roughness:.54});
    const burner=part(effect,new TorusGeometry(.107,.007,6,18),heatMat,'tgg-kitchen-live-burner',...stove);
    burner.rotation.x=-Math.PI/2;
    const steamCount=low?3:8;
    const steam=new InstancedMesh(new SphereGeometry(.026,6,5),
      new MeshBasicMaterial({color:'#ddd5ca',transparent:true,opacity:low?.15:.22,depthWrite:false}),steamCount);
    steam.name='tgg-kitchen-steam';
    steam.frustumCulled=false;effect.add(steam);
    const washCount=low?3:6;
    const wash=new InstancedMesh(new SphereGeometry(.012,6,5),
      new MeshBasicMaterial({color:'#9ccdd3',transparent:true,opacity:.52,depthWrite:false}),washCount);
    wash.name='tgg-kitchen-sink-water';
    wash.frustumCulled=false;effect.add(wash);
    for(const n of [fridge.out,cabinet.out,board.station,pan,plate.dish,food,bag,burner,steam,wash])n.visible=false;
    return {effect,fridge,cabinet,board,pan,plate,food,bag,burner,heatMat,steam,steamCount,wash,washCount,materials:Object.values(m)};
  }

  function restore(entries){for(const [node,visible] of entries)node.visible=visible;}
  function replace(which,visible) {
    if(which==='fridge'){
      if(visible&&!fridgeMasked){oldFridge=hideMatches(root,findFridge);fridgeMasked=true;}
      if(!visible&&fridgeMasked){restore(oldFridge);oldFridge=[];fridgeMasked=false;}
      setup.fridge.out.visible=visible;
    }else{
      if(visible&&!cabinetMasked){oldCabinet=hideMatches(root,findCabinet);cabinetMasked=true;}
      if(!visible&&cabinetMasked){restore(oldCabinet);oldCabinet=[];cabinetMasked=false;}
      setup.cabinet.out.visible=visible;
    }
  }

  function stop() {
    if(!setup)return;
    restore(oldFridge);restore(oldCabinet);
    oldFridge=[];oldCabinet=[];fridgeMasked=false;cabinetMasked=false;
    const geometries=new Set(),materials=new Set(setup.materials);
    setup.effect.traverse((node)=>{
      if(node.geometry)geometries.add(node.geometry);
      if(node.material)materials.add(node.material);
      if(node.isInstancedMesh)node.dispose();
    });
    setup.effect.removeFromParent();
    geometries.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
    setup=null;previous='';audioAt=-Infinity;last=null;
  }

  function update(frame={}, {hand=null,actor=null}={}) {
    const {phase,recipe,fast=false}=frame;
    if(fast||!phase||phase==='done'||phase==='cancelled'){stop();return null;}
    if(!setup)setup=start(recipe);
    const p=CLAMP(frame.progress),elapsed=Math.max(0,Number(frame.elapsed)||0);
    const handPoint=hand??frame.hand;
    const v=point(handPoint,[NaN,NaN,NaN]);
    const heading=Number.isFinite(frame.heading)?frame.heading:actor?.rotation?.y;
    const h=Number(heading)||0;
    const hasHand=v.every(Number.isFinite);
    const handVisible=hasHand||!!actor?.isObject3D;
    if(hasHand)root.worldToLocal(handLocal.set(...v));
    else if(handVisible){
      actor.getWorldPosition(handLocal);
      handLocal.x+=Math.sin(h)*.30;handLocal.y+=.96;handLocal.z+=Math.cos(h)*.30;
      root.worldToLocal(handLocal);
    }
    const {fridge,cabinet,board,pan,plate,food,bag,burner,heatMat,steam,steamCount,wash,washCount}=setup;
    function carry(node,fallback,y=0) {
      if(handVisible){node.position.copy(handLocal);node.position.y+=y;}
      else node.position.set(...fallback);
      if(Number.isFinite(heading))node.rotation.y=heading;
    }
    const isFridge=FRIDGE.has(phase);
    replace('fridge',isFridge);
    const open=phase==='fridge-open'?EASE(p):phase==='fridge-reach'?1:phase==='fridge-close'?1-EASE(p):0;
    fridge.door.rotation.y=1.45*open;
    fridge.lamp.visible=open>.075;
    if(fridge.practical)fridge.practical.intensity=2.3*open;
    fridge.stock.eggs.visible=phase!=='fridge-close'&&(phase!=='fridge-reach'||p<.52);

    const cabinetOpen=phase==='prep'?EASE(p/.12)*(1-EASE((p-.27)/.20)):0;
    replace('cabinet',cabinetOpen>.012);
    cabinet.hinge.rotation.y=-1.10*cabinetOpen;
    board.station.visible=BOARD.has(phase);
    const cutting=phase==='prep'&&p>.32;
    const sequence=cutting?(p-.32)/.68:0;
    const strokes=cutting?.5-.5*Math.cos(sequence*8*Math.PI):0;
    board.knife.position.set(-.036,.050+.100*strokes,-.032);
    board.knife.rotation.z=.30*strokes;
    board.knife.visible=phase==='prep';
    if(cutting&&handVisible){
      board.knife.position.copy(handLocal).sub(board.station.position);
      board.knife.position.y=Math.max(.065,board.knife.position.y);
    }
    board.whole.visible=phase==='prep'&&sequence<.73;
    board.whole.scale.x=1-.36*sequence;
    board.chopped.visible=phase==='prep'&&sequence>.15;
    board.chopped.scale.setScalar(.45+.55*sequence);
    if(previous===phase&&cutting&&strokes<.21&&elapsed>=audioAt+.24){
      audio?.cue?.('kitchen-chop',{gain:.40});audioAt=elapsed;
    }

    bag.visible=(phase==='fridge-reach'&&p>=.52)||phase==='fridge-close'||phase==='to-counter';
    if(bag.visible){
      const [x,y,z]=fridgeSpec.at;
      carry(bag,phase==='to-counter'?prep:[x+Math.sin(fridgeSpec.heading)*.35,y+.94,z+Math.cos(fridgeSpec.heading)*.35],.021);
    }

    const isHot=phase==='cook'||phase==='plate'&&p<.34;
    pan.visible=phase==='to-stove'||phase==='cook'||phase==='plate';
    if(phase==='to-stove')carry(pan,stove,.018);
    else {pan.position.set(...stove);pan.rotation.y=.66;}
    burner.visible=isHot;
    if(isHot)heatMat.emissiveIntensity=1.12+.41*Math.sin(elapsed*18)+.28*p;
    steam.visible=isHot;
    if(isHot){
      for(let i=0;i<steamCount;i++){
        const t=((elapsed*(.85+(i%3)*.13)+i*.147)%1+1)%1;
        dust.position.set(stove[0]+Math.sin(t*5+i*2.4)*(.023+.037*t),
          stove[1]+.075+.30*t,stove[2]+Math.cos(t*6.4+i*3.1)*(.018+.065*t));
        dust.scale.setScalar(.34+1.92*Math.sin(Math.PI*t));
        dust.updateMatrix();steam.setMatrixAt(i,dust.matrix);
      }
      steam.instanceMatrix.needsUpdate=true;
      if(previous!==phase||elapsed>=audioAt+.29){
        audio?.cue?.('kitchen-sizzle',{gain:phase==='plate'?.36:.78});audioAt=elapsed;
      }
    }

    plate.dish.visible=PLATE.has(phase);
    plate.fork.visible=phase!=='clean'&&phase!=='to-sink';
    plate.knife.visible=plate.fork.visible;
    const serving=point(frame.serving,table);
    if(phase==='to-table'||phase==='to-sink')carry(plate.dish,phase==='to-table'?serving:sink,.011);
    else if(phase==='clean')plate.dish.position.set(...sink);
    else plate.dish.position.set(...(phase==='plate'?plating:serving));
    if(!movement.has(phase))plate.dish.rotation.y=.25;
    plate.grime.visible=phase==='to-sink'||phase==='clean'&&p<.70;
    wash.visible=phase==='clean'&&p>.10&&p<.93;
    if(wash.visible){
      for(let i=0;i<washCount;i++){
        const t=(elapsed*2.1+i/washCount)%1;
        dust.position.set(sink[0]+Math.sin(i*2.4)*.034*t,sink[1]+.021+.17*(1-t),
          sink[2]+Math.cos(i*1.7)*.028*t);
        dust.scale.set(.75,.40+1.40*t,.75);
        dust.updateMatrix();wash.setMatrixAt(i,dust.matrix);
      }
      wash.instanceMatrix.needsUpdate=true;
      if(previous!==phase||elapsed>=audioAt+.32){
        audio?.cue?.('kitchen-rinse',{gain:.51});audioAt=elapsed;
      }
    }
    if(phase==='clean')plate.dish.scale.setScalar(1-.08*EASE(p));
    else plate.dish.scale.setScalar(1);
    // The existing seated meal renderer owns its bites and dish during 'eat';
    // this companion carries the same location of the dirty dish to the sink.
    food.visible=['to-stove','cook','plate','to-table','sit'].includes(phase);
    if(food.visible){
      if(phase==='plate'){
        a.copy(pan.position);a.y+=.022;
        b.copy(plate.dish.position);b.y+=.023;
        food.position.copy(a).lerp(b,EASE((p-.30)/.50));
        food.position.y+=Math.sin(Math.PI*EASE((p-.30)/.50))*.12;
      }else {
        food.position.copy(phase==='to-table'||phase==='sit'?plate.dish.position:pan.position);
        food.position.y+=.024;
      }
      food.rotation.y=phase==='to-table'||phase==='sit'?plate.dish.rotation.y:pan.rotation.y;
      if(phase==='cook'){
        food.rotation.y+=.045*Math.sin(elapsed*18);
        food.position.y+=.003+.004*Math.sin(elapsed*19.3);
      }
      food.scale.setScalar(phase==='cook'?.90+.10*EASE(p):1);
    }
    previous=phase;
    last={phase,fridgeOpen:open,fridgeStocked:isFridge&&open>.075,cabinetOpen,carrying:bag.visible?'ingredients':
      phase==='to-stove'?'skillet':phase==='to-table'||phase==='to-sink'?'plate':null,
      burner:isHot,steam:isHot?steamCount:0,suds:wash.visible?washCount:0,food:food.visible,plate:plate.dish.visible,leafDraws:0};
    setup.effect.traverseVisible(node=>{if(node.isMesh)last.leafDraws++;});
    return last;
  }

  return {update,stop,dispose:stop,destroy:stop,snapshot:()=>last&&{...last}};
}
