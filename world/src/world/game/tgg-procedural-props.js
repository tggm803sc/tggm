/** Original bounded 3D catalog assembles a mesh only for a preview or owned
 * placement. Variants reuse authored silhouettes and never prebuild a catalog
 * of WebGL objects. Geometry is batched by owned material. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const finite=(x)=>Number.isFinite(x)&&x>0;
const rgba=(hex,roughness=.67,metalness=.04)=>new THREE.MeshStandardMaterial({color:hex,roughness,metalness});
function assembler(def, opts){
 const {w,d,h}=def;
 const m={
  finish:rgba(opts.color??def.color??'#847b69',opts.roughness??.67,opts.metalness??.04),
  dark:rgba('#283134',.67,.21),wood:rgba('#624c3a',.76),linen:rgba('#e5dfd0',.90),
  glint:rgba('#9ca9ad',.40,.56),accent:rgba('#9b7055',.68),sage:rgba('#587653',.93),
  screen:rgba('#243b47',.22,.34),light:new THREE.MeshStandardMaterial({
   color:'#9de0cf',emissive:'#72c5b2',emissiveIntensity:.35,roughness:.67,
  }),
  shade:new THREE.MeshStandardMaterial({
   color:'#e1bc80',emissive:'#b88649',emissiveIntensity:.24,roughness:.83,
  }),
  glass:new THREE.MeshStandardMaterial({
   color:'#9abdc4',transparent:true,opacity:.34,roughness:.22,depthWrite:false,
   side:THREE.DoubleSide,forceSinglePass:true,
  }),
 };
 if(def.use==='watch'){m.screen.emissive.set('#4f889f');m.screen.emissiveIntensity=.12;}
 if(def.use==='listen')m.cone=rgba('#26363a',.74,.08);
 const bins=new Map(), group=new THREE.Group();
 group.name=def.shape;group.userData.tggCatalogForm=def.form??'';
 function put(geo,key,x,y,z,rx=0,ry=0,rz=0){
  // Rotating a normalized stock shape before non-uniform scaling keeps the
  // finished outline within a consistent metre-scale envelope.
  geo.rotateX(rx).rotateY(ry).rotateZ(rz).scale(w,h,d).translate(x*w,y*h,z*d);
  if(geo.index){const src=geo;geo=geo.toNonIndexed();src.dispose();}
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(geo);
 }
 function box(a,b,c,x,y,z,key='finish',r=0,rz=0){
  const geo=r?new RoundedBoxGeometry(a,b,c,1,Math.min(r,a*.40,b*.40,c*.40)):new THREE.BoxGeometry(a,b,c);
  put(geo,key,x,y,z,0,0,rz);
 }
 function oval(a,b,c,x,y,z,key='finish',axis='y',sides=18,taper=1){
  const geo=new THREE.CylinderGeometry(1,taper,1,sides);
  if(axis==='z')geo.rotateX(Math.PI/2);
  else if(axis==='x')geo.rotateZ(Math.PI/2);
  geo.scale(a,b,c);put(geo,key,x,y,z);
 }
 function pebble(a,b,c,x,y,z,key='finish',angle=0){
  put(new THREE.SphereGeometry(1,12,8).scale(a,b,c),key,x,y,z,0,0,angle);
 }
 function ring(a,b,c,x,y,z,key='glint',flat=false){
  const shape=new THREE.TorusGeometry(1,.11,7,22);
  if(flat)shape.rotateX(Math.PI/2);
  put(shape.scale(a,b,c),key,x,y,z);
 }
 function bar(a,b,r,key='dark'){
  const u=new THREE.Vector3(...a),v=new THREE.Vector3(...b),to=v.clone().sub(u),mid=u.clone().lerp(v,.5);
  const form=new THREE.CylinderGeometry(r,r,to.length(),8);
  form.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),to.normalize()));
  put(form,key,...mid.toArray());
 }
 function pipe(points,r,key='glint'){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  put(new THREE.TubeGeometry(curve,14,r,7,false),key,0,0,0);
 }
 function feet(y,x=.37,z=.35,key='dark',splay=false){
  for(const a of [-1,1])for(const b of [-1,1]){
   const k=splay?1.10:1;
   bar([a*x*k,.024,b*z*k],[a*x,y,b*z],.023,key);
  }
 }
 function screen(x,y,z,a=.70,b=.34,key='screen'){
  box(a+.032,b+.030,.05,x,y,z,'dark',.012);
  box(a,b,.008,x,y,z+.028,key);
  for(let i=0;i<4;i++)box(a*.107,b*.038,.007,x+a*(-.33+i*.22),y-b*.30,z+.034,'light');
 }
 function commit(){
  for(const [key,geos] of bins){
   const geo=geos.length===1?geos[0]:mergeGeometries(geos);
   if(geos.length>1)geos.forEach(g=>g.dispose());
   const mesh=new THREE.Mesh(geo,m[key]);
   mesh.castShadow= !['glass','light','shade'].includes(key);
   mesh.receiveShadow=!['glass','light'].includes(key);
   mesh.name=key==='screen'&&def.use==='watch'?'build-power-display':key==='cone'?'build-speaker-cone':'tgg-catalog-'+key;
   if(['light','shade'].includes(key)&&(def.use==='lights'||def.use==='watch'||def.use==='listen'))mesh.userData.nightEmitter=true;
   group.add(mesh);
  }
  for(const [key,mat] of Object.entries(m))if(!bins.has(key))mat.dispose();
  return group;
 }
 return {def,box,oval,pebble,ring,bar,pipe,feet,screen,commit};
}

const familyMatch=(q,terms)=>terms.some(term=>q.includes(term));
export function createTggProceduralProp(definition, options={}){
 if(!definition||typeof definition.shape!=='string'||!definition.shape.startsWith('catalog-')||
   ![definition.w,definition.d,definition.h].every(finite))return null;
 const key=definition.shape.slice(8);
 if(!Object.hasOwn(COMPOSERS,key))return null;
 const a=assembler(definition,options);
 COMPOSERS[key](a,String(definition.form??'').toLowerCase());
 return a.commit();
}

const COMPOSERS={
 // Per-form detail is structural: cable stands, screens, cabinets and lift
 // supports live inside the matching footprint and do not create new collision.
 rig({def,box,feet,oval,ring,bar,screen,pipe},q){
  const bare=familyMatch(q,['mic','shield','guitar','rack','monitor','speaker','amp']);
  if(familyMatch(q,['mic','shield'])){
   oval(.328,.056,.31,0,.036,0,'dark');bar([0,.05,-.07],[0,.87,-.07],.016,'glint');
   bar([0,.79,-.07],[.16,.88,.035],.012);
   if(q==='ribbon-mic'){
    box(.174,.181,.133,.16,.887,.035,'finish',.031);
    for(let i=0;i<5;i++)box(.129,.009,.024,.16,.838+i*.021,.105,'glint');
   }else{
    oval(.058,.140,.056,.16,.907,.041,'finish');
    ring(.105,.111,.05,.124,.870,.205,'dark');
   }
   return;
  }
  if(familyMatch(q,['guitar','bass','pedal'])){
   box(.85,.12,.69,0,.076,0,'dark',.03);
   if(q.includes('pedal')){
    for(const x of [-.28,0,.28]){box(.21,.33,.52,x,.304,.03,'finish',.03);oval(.032,.18,.032,x,.63,.21,'glint');}
    bar([-.39,.51,-.31],[.39,.51,-.31],.037,'dark');
   }else{
    oval(.31,.45,.136,0,.315,.039,'finish','z',17);
    oval(.17,.30,.149,0,.470,.045,'finish','z',14);
    box(.078,.51,.095,0,.680,.084,'wood',.009);
    box(.155,.077,.119,0,.951,.076,'glint',.011);
    for(const x of [-.015,0,.015])bar([x,.239,.129],[x,.944,.124],.004,'glint');
    oval(.107,.081,.025,0,.447,.131,'dark','z');
   }
   return;
  }
  if(q==='acoustic-gobo'){
   for(const x of [-.371,.371])box(.083,.058,.918,x,.033,0,'dark',.014);
   for(const x of [-.407,.407])box(.069,.896,.177,x,.491,-.008,'wood',.012);
   box(.784,.816,.149,0,.519,-.008,'finish',.021);
   for(let i=0;i<9;i++)box(.719,.052,.033,0,.203+i*.080,.086,i%2?'dark':'linen',.002);
   return;
  }
  if(q==='reel-recorder'||q==='talkback-panel'){
   feet(.186,.326,.356,'dark');
   box(.905,.719,.864,0,.552,0,'finish',.033);
   box(.820,.616,.045,0,.583,.431,'dark',.009);
   if(q==='reel-recorder'){
    for(const x of [-.203,.203]){
     ring(.167,.185,.095,x,.682,.467,'glint');
     oval(.073,.081,.036,x,.682,.468,'glint','z');
     for(let i=0;i<3;i++){const z=i*2.094;bar([x,.682,.468],[x+.146*Math.sin(z),.682+.164*Math.cos(z),.471],.013,'glint');}
    }
    bar([-.257,.547,.472],[.271,.543,.472],.012,'wood');
   }else{
    for(let i=0;i<6;i++)for(const y of [.437,.513,.589])box(.054,.043,.016,-.263+i*.092,y,.467,i===2?'light':'finish',.004);
    pipe([[.243,.695,.402],[.243,.827,.320],[.179,.912,.342],[.157,.927,.392]],.018,'glint');
    oval(.061,.064,.038,.153,.934,.392,'dark','z');
   }
   return;
  }
  if(bare||q==='studio-subwoofer'){
   box(.90,.88,.87,0,.490,0,'finish',.035);
   box(.82,.79,.031,0,.49,.435,'dark');
   if(familyMatch(q,['speaker','monitor','woofer'])){
    for(const [y,r] of q.includes('woofer')?[[.518,.311]]:[[.38,.26],[.72,.16]]){
     ring(r,r*.74,.105,0,y,.458,'glint');
     oval(r*.86,r*.66,.038,0,y,.463,'dark','z');
     oval(r*.29,r*.249,.041,0,y,.469,def.use==='listen'?'cone':'finish','z');
    }
   }else{
    for(let i=0;i<5;i++){
     const y=.17+.159*i;
     box(.70,.119,.024,0,y,.465,i%2?'dark':'finish');
     if(i===2)screen(.079,y,.460,.41,.064);
     else for(let j=0;j<5;j++)oval(.035,.027,.026,-.263+j*.127,y,.484,'glint','z',9);
    }
   }
   return;
  }
  feet(.66,.397,.358,'dark',true);box(.94,.050,.87,0,.672,0,'wood',.009);
  box(.82,.175,.71,0,.783,.01,'finish',.028);
  if(familyMatch(q,['keyboard','piano','organ','synth'])){
   for(let i=0;i<16;i++){const x=-.361+i*.048;
    box(.045,.047,.36,x,.873,.160,'linen');
    if(i%7!==2&&i%7!==6&&i<15)box(.028,.073,.244,x+.023,.912,.091,'dark');
   }
   screen(.09,.900,-.237,.29,.066);
  }else if(familyMatch(q,['drum','pad','sampler'])){
   for(let row=0;row<3;row++)for(let col=0;col<5;col++)
    box(.113,.034,.176,(col-2)*.139,.898,.03+(row-1)*.205,col===2?'light':'dark',.005);
   for(const x of [-.28,.28])oval(.056,.062,.040,x,.938,-.32,'glint');
  }else {
   for(let i=0;i<7;i++){
    const x=-.337+i*.112;
    box(.027,.020,.36,x,.889,.122,'dark');box(.069,.035,.060,x,.916,.159 + (i%3)*.052,'glint');
   }
   screen(.044,.936,-.274,.40,.092);
  }
 },
 media({def,box,feet,oval,ring,bar,screen,pebble,pipe},q){
  const movingSound=()=>def.use==='listen';
  if(familyMatch(q,['theater','cinema','projector'])){
   feet(.231,.38,.34,'wood',true);
   box(.91,.056,.79,0,.250,0,'wood',.013);
   box(.665,.216,.782,0,.390,.035,'dark',.020);
   box(.65,.309,.61,0,.669,.018,'finish',.031);
   oval(.123,.112,.075,.172,.691,.349,'dark','z');
   oval(.080,.081,.038,.172,.691,.386,'screen','z');
   for(let i=0;i<5;i++)box(.028,.103,.017,-.294+i*.047,.697,.356,'dark');
   if(!q.includes('projector')){
    bar([-.358,.245,-.32],[-.358,.924,-.32],.024);bar([.358,.245,-.32],[.358,.924,-.32],.024);
    screen(0,.775,-.341,.879,.405);
   }
   return;
  }
  if(familyMatch(q,['tower','speaker','soundbar','subwoofer'])){
   const flat=q.includes('soundbar');box(.93,.89,.91,0,.48,0,'finish',.035);
   box(.819,.762,.048,0,.506,.454,'dark',.019);
   for(const x of flat?[-.31,-.157,0,.157,.31]:[0]){
    for(const y of flat?[.51]:[.32,.67]){
     const r=flat?.067:y<.5?.264:.188;
     ring(r,.139,.12,x,y,.472,'glint');
     oval(r*.77,.116,.019,x,y,.483,movingSound(q)?'cone':'screen','z');
    }
   }
   return;
  }
  if(familyMatch(q,['radio','boombox','cassette','tape','dvd','receiver','stream'])){
   box(.90,.70,.87,0,.443,0,'finish',.047);box(.817,.51,.045,0,.461,.447,'dark',.014);
   for(const x of [-.286,.286]){
    if(familyMatch(q,['radio','boom','tape','cassette'])){
     ring(.119,.185,.09,x,.418,.474,'glint');
     oval(.096,.139,.018,x,.414,.484,'screen','z');
    }else oval(.062,.147,.043,x,.455,.474,'glint','z');
   }
   screen(0,.586,.451,.232,.129);box(.231,.058,.011,0,.349,.485,'glint',.007);
   if(familyMatch(q,['radio','boom'])){
    pipe([[-.244,.791,-.09],[-.205,.964,-.14],[.196,.964,-.14],[.248,.785,-.09]],.018,'dark');
   }
   return;
  }
  feet(.23,.37,.36,'wood');box(.85,.051,.80,0,.254,0,'finish',.012);
  box(.488,.095,.46,0,.341,0,'dark',.017);
  if(familyMatch(q,['crt','retro'])){
   box(.828,.557,.702,0,.651,-.022,'finish',.044);
   screen(-.071,.663,.330,.627,.426);
   for(const y of [.566,.639,.705])oval(.024,.030,.038,.311,y,.365,'glint','z');
  }else{
   bar([0,.335,-.10],[0,.529,-.097],.042);
   screen(0,.709,-.064,.911,.512);
  }
 },
 seating({def,box,feet,oval,bar,pebble,pipe},q){
  const y=Math.min(.96,(def.seatY??def.h*.53)/def.h);
  const stool=familyMatch(q,['stool','ottoman','pouf','floor']);
  if(q==='modular-pouf'){
   oval(.408,.134,.413,0,.074,0,'wood','y',22,.93);
   oval(.463,y-.095,.457,0,(y+.085)*.50,0,'finish','y',22,.95);
   for(const x of [-.221,0,.221])for(const z of [-.183,.183])pebble(.021,.013,.027,x,y-.004,z,'linen');
   return;
  }
  if(q==='floor-cushion'){
   box(.933,.311,.923,0,.174,0,'wood',.047);
   box(.904,y-.242,.887,0,(y+.248)/2,0,'finish',.062);
   for(const x of [-.296,0,.296])pebble(.025,.018,.025,x,y+.004,0,'linen');
   return;
  }
  const wide=familyMatch(q,['sofa','couch','sectional','loveseat','bench','banquette','settee']);
  const count=wide?(/loveseat|settee/.test(q)?2:3):1;
  if(q.includes('swivel')){
   oval(.368,.071,.362,0,.035,0,'dark');bar([0,.059,0],[0,y-.135,0],.061,'glint');
   for(let i=0;i<5;i++){
    const c=i*Math.PI*2/5;
    bar([0,.043,0],[Math.sin(c)*.385,.039,Math.cos(c)*.385],.022);
   }
  }else if(q.includes('rock')){
   for(const x of [-.323,.323])
    pipe([[x,.105,-.41],[x,.045,-.21],[x,.027,.07],[x,.059,.29],[x,.117,.43]],.029,'wood');
   for(const x of [-.32,.32])for(const z of [-.23,.23])bar([x,.068,z],[x,y-.13,z*.91],.032,'wood');
  }else feet(y-.142,.326,.324,'wood',!wide);
  box(.887,.164,.757,0,y-.122,0,'wood',.026);
  for(let i=0;i<count;i++){
   const x=((i+.5)/count-.5)*.907;
   box(.886/count,.154,.741,x,y-.065,.037,'finish',.043);
   if(stool||q.includes('backless'))continue;
   const s=(1-y)*.93;
   box(.888/count,s,.151,x,y+s/2+.016,-.324,'finish',.043);
   if(q.includes('sectional')&&i===0)box(.27,.13,.166,x,y-.052,.393,'finish',.035);
   if(q.includes('recline'))box(.692,(1-y)*.22,.173,x,.905,-.346,'linen',.041);
  }
  if(!stool&&familyMatch(q,['sofa','couch','reclin','wing','love','section','carver','captain','accent','lounge','settee'])){
   for(const x of [-.414,.414]){
    const top=y+(1-y)*.193;
    box(.123,.167,.725,x,top,-.031,'finish',.037);
   }
  }
  if(q.includes('ottoman')||q.includes('tuft')){
   for(const x of [-.243,0,.243])for(const z of [-.218,.225])pebble(.022,.018,.032,x,y+.013,z,'linen');
  }
 },
 table({box,oval,feet,bar},q){
  const round=familyMatch(q,['round','oval','pedestal','bistro','nest']);
  const console=familyMatch(q,['console','writing','work','desk','vanity']);
  if(round){
   oval(.355,.079,.339,0,.048,0,'dark');
   bar([0,.08,0],[0,.845,0],.063,'wood');
   oval(.477,.098,.47,0,.924,0,'finish');
  }else{
   feet(.867,.372,.373,'wood',!console);
   box(.964,.091,.955,0,.938,0,'finish',.018);
   box(.883,.095,.853,0,.856,0,'wood',.011);
  }
  if(console){
   box(.775,.171,.540,0,.715,.101,'wood',.016);
   for(const x of [-.190,.190]){
    box(.34,.147,.035,x,.724,.379,'finish',.011);
    box(.086,.027,.019,x,.725,.406,'glint',.005);
   }
  }
  if(familyMatch(q,['coffee','nest','utility','fold','craft']))box(.674,.036,.721,0,.365,0,'wood',.018);
  if(q==='breakfast-counter')bar([-.339,.331,.258],[.339,.331,.258],.024,'glint');
  if(q==='banquet-folding')for(const x of [-.365,.365]){
    bar([x,.045,-.345],[x,.653,.273],.019,'glint');bar([x,.045,.345],[x,.653,-.273],.019,'glint');
  }
 },
 storage({box,feet,oval,bar},q){
  if(q==='clothes-rack'||q==='instrument-rack'){
   for(const x of [-.403,.403])box(.097,.086,.882,x,.044,0,'dark',.010);
   for(const x of [-.390,.390])bar([x,.076,-.020],[x,.892,-.020],.025,'glint');
   if(q==='clothes-rack'){
    bar([-.413,.925,-.025],[.413,.925,-.025],.026,'glint');
    for(let i=0;i<5;i++){
     const x=-.263+i*.129;
     box(.079,.426+(i%2)*.056,.587,x,.584-(i%2)*.022,0,i%2?'linen':'accent',.012);
     oval(.044,.068,.076,x,.858,-.015,'finish','z');
    }
   }else {
    for(const y of [.187,.441,.711])box(.811,.068,.799,0,y,.016,'wood',.011);
    for(const x of [-.263,0,.263]){oval(.101,.187,.083,x,.377,.171,'finish','z');bar([x,.424,.152],[x,.878,.151],.018,'wood');}
   }
   return;
  }
  if(q==='tape-cart'){
   for(const x of [-.380,.380])for(const z of [-.335,.335]){
    oval(.049,.074,.077,x,.077,z,'dark','x',13);
    bar([x,.103,z],[x,.898,z],.028,'glint');
   }
   for(const y of [.303,.579,.839]){
    box(.867,.049,.841,0,y,0,'finish',.010);
    for(const x of [-.303,-.137,.03,.196])box(.126,.088,.332,x,y+.064,.054,'wood',.009);
   }
   bar([-.382,.923,-.357],[.382,.923,-.357],.021,'dark');
   return;
  }
  if(q==='vanity'){
   feet(.432,.371,.362,'wood');
   box(.929,.147,.871,0,.481,0,'finish',.029);
   for(const x of [-.279,.279])box(.27,.14,.057,x,.466,.447,'wood',.016);
   box(.452,.404,.054,0,.759,-.309,'wood',.022);
   box(.405,.360,.014,0,.764,-.274,'glint',.013);
   for(const x of [-.324,.324]){
    box(.199,.326,.045,x,.727,-.246,'wood',.012);
    box(.163,.292,.018,x,.725,-.217,'glint',.008);
   }
   return;
  }
  const open=familyMatch(q,['shelf','bookcase','rack','cubby','shoe','hutch','display','ladder','vinyl','record']);
  feet(.107,.387,.361,'wood');box(.912,.078,.829,0,.140,0,'wood',.014);
  box(.931,.071,.907,0,.947,0,'finish',.014);
  for(const x of [-.427,.427])box(.079,.794,.853,x,.535,0,'finish',.006);
  box(.817,.778,.056,0,.541,-.411,'wood');
  if(open){
   const runs=q.includes('shoe')?3:q.includes('ladder')?4:5;
   for(let i=0;i<runs;i++){
    const tier=.225+i*(.649/(runs-1));
    box(.811,.029,.804,0,tier,0,'finish',.006);
    for(let j=0;j<4;j++){
     const tall=(.090+(j%3)*.019)*(q.includes('record')?1.18:1);
     if(i<runs-1&&(i%2||j<2))box(.045,tall,.296,-.334+j*.093,tier+tall*.53,.143,j%2?'linen':'accent',.004);
    }
   }
   if(q.includes('cubby'))for(const x of [-.147,.147])box(.048,.755,.760,x,.526,0,'finish');
  }else{
   const tall=familyMatch(q,['wardrobe','locker','armoire','closet','pantry','filing']);
   const rows=tall?1:q.includes('sideboard')?2:4,cols=tall||q.includes('sideboard')?2:1;
   for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const x=((j+.5)/cols-.5)*.802,y=.172+(.741/rows)*(i+.5),a=.799/cols,b=.683/rows;
    box(a,b,.057,x,y,.420,'finish',.012);
    if(tall)bar([x+(j===0?.123:-.123),.414,.461],[x+(j===0?.123:-.123),.629,.461],.012,'glint');
    else box(.135,.020,.037,x,y,.459,'glint',.005);
   }
  }
 },
 bed({def,box,feet,oval,bar},q){
  const bunk=q.includes('bunk')||q.includes('loft'), day=q.includes('daybed'), futon=q.includes('futon');
  const rest=Math.min(.70,(def.restY??def.h*.46)/def.h);
  const rail=Math.max(.087,rest-.221);
  feet(rail,.371,.381,'wood');box(.936,.120,.934,0,rail+.068,0,'wood',.020);
  const sleep=(y)=>{
   box(.904,.133,.889,0,y,0,'linen',.036);
   box(.860,.084,.595,0,y+.071,.122,'finish',.021);
   const n=q.includes('single')||bunk?1:2;
   for(let i=0;i<n;i++)box(.71/n,.085,.243,((i+.5)/n-.5)*.765,y+.085,-.296,'linen',.026);
  };
  sleep(rest-.112);
  if(q==='platform-drawers')for(const x of [-.465,.465])for(const z of [-.175,.175]){
   box(.035,.098,.255,x,rail+.061,z,'wood');
   box(.024,.017,.082,Math.sign(x)*.477,rail+.065,z,'glint');
  }
  if(bunk){
   for(const x of [-.412,.412])for(const z of [-.414,.412])box(.061,.935,.065,x,.487,z,'wood',.011);
   box(.927,.073,.906,0,.736,0,'wood',.012);sleep(.823);
   for(const x of [-.422,.422])box(.067,.057,.820,x,.953,0,'finish',.010);
   for(const x of [.154,.321])bar([x,.03,.445],[x,.847,.388],.023,'wood');
   for(let j=1;j<5;j++)bar([.154,j*.177,.43],[.321,j*.177,.43],.017,'wood');
  }else if(day||futon){
   box(.925,.515,.161,0,.723,-.345,'finish',.052);
   if(day)for(const x of [-.414,.414])box(.119,.35,.781,x,.573,0,'wood',.022);
  }else{
   box(.922,.466,.081,0,.752,-.427,'finish',.032);
   for(const x of [-.315,-.105,.105,.315])box(.033,.378,.026,x,.765,-.376,'wood',.005);
   box(.919,.166,.095,0,.381,.421,'wood',.015);
  }
 },
 kitchen({box,oval,ring,feet,pipe,screen,bar},q){
  const counters=['dual-sink-island','range-hood-cart','dish-machine','platter-warmer'];
  const glaze=['dish-machine','bakery-oven','platter-warmer'];
  const fridge=q==='upright-freezer';
  if(counters.includes(q))feet(.112,.381,.367,'dark');
  const h=q==='bakery-oven'?.86:fridge?.889:q==='range-hood-cart'?.49:.76;
  box(.912,h-.056,.859,0,.078+h/2,0,'finish',.028);
  box(.941,.058,.871,0,.073+h,0,'linen',.018);
  if(q==='dual-sink-island'){
   for(const x of [-.218,.218]){
    oval(.170,.018,.254,x,.883,.015,'glint');
    oval(.139,.013,.223,x,.894,.015,'dark');
    pipe([[x,.884,-.293],[x,.962,-.30],[x,.966,-.177],[x,.932,-.118]],.021,'glint');
    box(.363,.426,.041,x,.430,.432,'wood',.021);
    box(.103,.022,.020,x,.523,.467,'glint',.005);
   }
  }else if(q==='range-hood-cart'){
   for(const x of [-.23,.23])for(const z of [-.205,.205]){
    ring(.141,.054,.125,x,.600,z,'dark',true);
    oval(.090,.017,.105,x,.582,z,'dark');
   }
   for(const x of [-.373,.373])bar([x,.552,-.343],[x,.904,-.343],.028,'dark');
   box(.872,.158,.561,0,.893,-.146,'glint',.024);
   box(.734,.025,.432,0,.807,-.126,'dark');
   box(.610,.060,.021,0,.562,.454,'dark',.007);
  }else if(glaze.includes(q)){
   const yr=q==='dish-machine'? .47:.507;
   box(.794,.432,.059,0,yr,.437,'dark',.028);
   box(.655,.311,.016,0,yr+.031,.477,q==='dish-machine'?'glint':'screen',.008);
   box(.512,.027,.030,0,yr+.190,.483,'glint',.005);
   screen(.112,.812,.432,.243,.071);
   for(const x of [-.335,-.20])oval(.039,.045,.038,x,.806,.474,'glint','z',12);
   if(q==='platter-warmer')for(const z of [-.259,.259])box(.743,.062,.082,0,.920,z,'glint',.009);
   if(q==='bakery-oven')for(const z of [-.227,.03,.273])box(.608,.030,.09,0,.958,z,'dark',.008);
  }else if(fridge){
   box(.836,.689,.051,0,.589,.434,'finish',.018);
   box(.832,.014,.054,0,.451,.444,'dark');
   box(.036,.273,.053,-.266,.661,.462,'glint',.01);
   box(.036,.141,.052,-.266,.362,.464,'glint',.01);
   screen(.167,.764,.436,.194,.109);
  }else{
   box(.816,.380,.070,0,.652,.438,'dark',.025);
   box(.633,.234,.131,0,.705,.386,'screen',.014);
   if(q==='gravity-soda'){
    for(const x of [-.234,-.077,.077,.234]){
     box(.097,.073,.027,x,.747,.467,'light',.004);
     pipe([[x,.683,.457],[x,.592,.463],[x,.564,.427]],.020,'glint');
    }
   }else{
    oval(.056,.064,.013,-.131,.706,.477,'light','z',14);
    oval(.056,.064,.013,.131,.706,.477,'glint','z',14);
    pipe([[0,.686,.425],[0,.570,.447],[0,.535,.414]],.031,'glint');
   }
   box(.658,.044,.160,0,.463,.396,'glint',.007);
  }
 },
 wash({def,box,oval,ring,feet,pebble,pipe,screen,bar},q){
  if(q==='clawfoot-tub'){
   feet(.132,.348,.345,'glint',true);
   oval(.473,.671,.453,0,.449,0,'finish','y',22,.78);
   oval(.408,.074,.396,0,.795,0,'screen');
   ring(.395,.088,.383,0,.812,0,'linen',true);
   pipe([[.129,.801,-.311],[.129,.939,-.316],[.129,.967,-.183],[.129,.920,-.122]],.024,'glint');
  }else if(q==='standing-shower'){
   box(.915,.093,.907,0,.049,0,'linen',.024);
   oval(.087,.018,.073,-.239,.110,-.256,'glint');
   for(const x of [-.422,.422])for(const z of [-.414,.414])box(.045,.818,.032,x,.542,z,'glint');
   box(.791,.769,.015,0,.535,.413,'glass');
   box(.018,.768,.778,.421,.538,0,'glass');
   box(.802,.793,.031,0,.533,-.417,'finish');
   for(const y of [.166,.929])box(.845,.038,.069,0,y,.419,'glint',.008);
   pipe([[.131,.601,-.366],[.131,.850,-.366],[.131,.888,-.144],[.131,.860,-.098]],.019);
   oval(.096,.051,.110,.131,.835,-.106,'glint');
  }else if(q==='pedestal-sink'){
   oval(.289,.056,.296,0,.036,0,'finish');
   oval(.180,.573,.184,0,.309,-.028,'finish','y',12,.85);
   oval(.436,.227,.405,0,.712,.019,'linen','y',22,.8);
   oval(.337,.019,.268,0,.838,.041,'screen');
   pipe([[0,.801,-.292],[0,.934,-.295],[0,.971,-.156],[0,.932,-.107]],.019);
  }else if(q==='compact-toilet'){
   oval(.294,.050,.331,0,.028,.030,'finish');
   oval(.22,.308,.260,0,.178,.032,'finish','y',14,1.27);
   oval(.408,.239,.357,0,.397,.083,'linen');
   oval(.309,.022,.270,0,.521,.102,'screen');
   box(.711,.478,.301,0,.704,-.302,'finish',.038);
   box(.739,.058,.327,0,.955,-.301,'linen',.013);
  }else if(q==='vanity-mirror'||q==='towel-warmer'){
   feet(.148,.355,.319,'dark');box(.853,.103,.724,0,.153,0,'wood',.013);
   if(q==='vanity-mirror'){
    box(.911,.331,.859,0,.308,0,'finish',.027);
    box(.739,.392,.082,0,.726,-.278,'wood',.025);
    box(.653,.319,.016,0,.733,-.223,'glint',.009);
    for(const x of [-.337,.337])for(let i=0;i<3;i++)pebble(.042,.026,.041,x,.614+i*.088,-.21,'shade');
   }else{
    for(const x of [-.331,.331])bar([x,.166,0],[x,.953,0],.039,'glint');
    for(let i=0;i<9;i++)bar([-.327,.244+i*.084,0],[.327,.244+i*.084,0],.020,'glint');
    box(.441,.276,.099,.104,.609,.078,'linen',.015);
   }
  }else if(q==='hamper-sorter'){
   for(const x of [-.215,.215]){
    box(.391,.849,.864,x,.447,0,'finish',.035);
    for(let i=0;i<9;i++)box(.357,.015,.020,x,.14+i*.079,.436,'wood');
    box(.418,.060,.883,x,.907,0,'linen',.019);
   }
  }else if(q==='scale-station'){
   box(.877,.638,.844,0,.350,0,'dark',.035);
   box(.895,.167,.887,0,.753,0,'finish',.027);
   screen(0,.861,-.185,.297,.087);
  }else{
   const y=(def.restY??def.seatY??def.h*.82)/def.h;
   feet(y-.13,.366,.375,'wood',q==='massage-bed');
   box(.917,.137,.914,0,y-.128,0,'wood',.020);
   if(q==='sauna-bench'){
    for(let i=0;i<7;i++)box(.894,.061,.115,0,y-.031,-.367+i*.122,'finish',.011);
    for(const x of [-.411,.411])bar([x,y,-.384],[x,.879,-.384],.025,'wood');
    box(.902,.181,.097,0,.881,-.383,'wood',.013);
   }else {
    box(.874,.139,.685,0,y-.068,.101,'finish',.027);
    oval(.280,.102,.198,0,y+.028,-.300,'linen');
    oval(.113,.034,.087,0,y+.086,-.309,'dark');
   }
  }
 },
 arcade({box,feet,oval,ring,bar,screen,pipe,pebble},q){
  const desk=familyMatch(q,['foosball','pool','hockey']);
  if(desk||q==='pinball'){
   feet(.543,.364,.335,'dark');
   box(.932,.223,.900,0,.646,0,'finish',.018);
   box(.798,.035,.757,0,.777,0,q==='pool-table'?'sage':'screen',.010);
   for(const x of [-.437,.437])box(.087,.100,.921,x,.805,0,'wood',.007);
   if(q==='foosball'){
    for(let row=0;row<4;row++){
     const z=-.283+row*.188;
     bar([-.475,.820,z],[.475,.820,z],.020,'glint');
     for(const x of [-.22,0,.22])box(.066,.101,.050,x,.798,z,row%2?'linen':'accent',.008);
    }
   }else if(q==='pool-table'){
    for(const x of [-.37,.37])for(const z of [-.337,0,.337])oval(.054,.014,.059,x,.793,z,'dark','y');
    for(let i=0;i<6;i++)pebble(.025,.037,.026,-.182+i*.054,.821,-.033+(i%2)*.078,i%2?'accent':'linen');
   }else if(q==='air-hockey'){
    box(.782,.011,.009,0,.799,0,'linen');
    ring(.127,.018,.134,0,.807,0,'light',true);
    for(const z of [-.228,.228])oval(.067,.071,.072,0,.837,z,'accent');
   }else {
    screen(0,.900,-.319,.652,.131);
    for(const [x,z] of [[-.216,-.11],[.216,-.11],[0,.138]])oval(.044,.075,.047,x,.836,z,'light');
   }
  }else if(q==='dance-pad'){
   box(.943,.876,.917,0,.450,0,'dark',.034);
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=(i-1)*.289,z=(j-1)*.289;
    box(.272,.077,.267,x,.928,z,(i+j)%2?'light':'finish',.014);
    if(i!==1||j!==1)box(.059,.009,.136,x,.969,z,'linen');
   }
  }else if(q==='dart-backboard'){
   feet(.546,.365,.360,'wood');
   box(.886,.559,.179,0,.678,-.172,'finish',.031);
   oval(.264,.229,.046,0,.716,-.066,'dark','z',24);
   for(const r of [.067,.148,.208])ring(r,r*.90,.10,0,.716,-.030,'glint');
   oval(.037,.034,.012,0,.716,-.010,'light','z');
  }else if(q==='display-robot'){
   oval(.331,.068,.308,0,.043,0,'glint');
   box(.506,.358,.339,0,.540,0,'finish',.054);
   box(.479,.208,.381,0,.849,.033,'finish',.043);
   screen(0,.853,.242,.310,.096);
   for(const x of [-.335,.335]){
    pipe([[x,.348,.046],[x,.513,.038],[x*.77,.633,.006]],.052,'glint');
    box(.129,.276,.165,x*.491,.192,.054,'dark',.027);
   }
  }else{
   feet(.131,.354,.345,'dark');
   const monitor=q==='gaming-monitor-arm';
   if(monitor){
    box(.741,.069,.806,0,.225,0,'finish',.022);
    pipe([[.223,.254,-.159],[.223,.483,-.166],[.155,.613,-.229],[-.008,.698,-.120]],.027);
    screen(0,.765,-.066,.884,.429);
   }else {
    box(.885,.835,.831,0,.469,0,'finish',.031);
    box(.799,.599,.034,0,.619,.414,'dark',.009);
    screen(0,.721,.436,.639,.348);
    if(q==='racing-cabinet'){
     ring(.187,.102,.079,0,.457,.467,'glint');
     oval(.081,.074,.034,0,.459,.473,'dark','z');
    }else{
     box(.550,.099,.096,0,.390,.443,'wood',.012);
     pipe([[-.299,.486,.455],[-.274,.524,.448],[-.267,.559,.409]],.010,'glint');
     for(const x of [.075,.201])oval(.037,.022,.034,x,.452,.455,'light');
    }
   }
  }
 },
 lamp({box,oval,pipe,bar,pebble},q){
  oval(.330,.053,.320,0,.029,0,'dark');
  if(q==='arc-floor'){
   pipe([[-.093,.053,-.075],[-.093,.647,-.075],[-.078,.880,-.059],
    [.052,.949,-.041],[.257,.875,.031]],.022,'glint');
   oval(.191,.128,.214,.233,.814,.035,'finish','y',16,1.16);
   oval(.139,.047,.146,.233,.736,.035,'shade');
  }else if(q==='banker-desk'){
   oval(.086,.396,.084,0,.239,-.043,'glint');
   box(.711,.160,.471,0,.799,.010,'sage',.039);
   box(.578,.059,.356,0,.699,.042,'shade',.008);
   bar([0,.422,-.040],[0,.740,.014],.025,'glint');
  }else if(q==='paper-lantern'){
   bar([0,.065,0],[0,.798,0],.017,'wood');
   pebble(.332,.273,.327,0,.700,0,'shade');
   for(const y of [.477,.550,.645,.755,.850,.919]){
    const rr=.315*Math.sqrt(Math.max(.06,1-((y-.7)/.27)**2));
    oval(rr,.008,rr,0,y,0,'linen');
   }
  }else if(q==='industrial-cage'){
   bar([0,.045,-.071],[0,.801,-.071],.025,'dark');
   oval(.252,.091,.236,0,.940,-.045,'dark');
   pebble(.089,.136,.098,0,.743,.026,'shade');
   for(let n=0;n<8;n++){
    const a=n*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
    pipe([[x*.213,.912,z*.197],[x*.239,.703,z*.233],[x*.153,.587,z*.166]],.012,'glint');
   }
  }else{
   box(.889,.180,.725,0,.536,0,'finish',.017);
   bar([0,.055,0],[0,.548,0],.081,'wood');
   for(const x of [-.33,-.165,0,.165,.33])pebble(.070,.117,.090,x,.771,.246,'shade');
   box(.912,.080,.715,0,.921,0,'dark',.011);
  }
 },
 plant({box,oval,pebble,bar,pipe},q){
  if(q==='terrarium'){
   box(.913,.135,.863,0,.087,0,'finish',.024);
   box(.854,.237,.793,0,.244,0,'wood',.015);
   for(const x of [-.415,.415])box(.022,.555,.80,x,.576,0,'glass');
   for(const z of [-.405,.405])box(.829,.549,.019,0,.58,z,'glass');
   box(.854,.023,.846,0,.875,0,'glass');
   for(const x of [-.419,.419])for(const z of [-.406,.406])
    bar([x,.309,z],[x,.875,z],.015,'glint');
   for(let i=0;i<7;i++)pebble(.049+(i%2)*.030,.113+(i%3)*.054,.058,
    -.286+i*.094,.402+(i%2)*.052,-.090+(i%3)*.093,'sage',(i%3-1)*.31);
  }else if(q==='bonsai'){
   oval(.321,.132,.310,0,.086,.016,'finish','y',18,.94);
   oval(.27,.026,.249,0,.157,.013,'wood');
   pipe([[0,.165,.029],[-.069,.292,.018],[.082,.635,-.032],[.04,.808,-.044]],.032,'wood');
   for(const [x,y,z] of [[-.299,.515,.071],[.266,.634,.111],[.025,.849,-.103],[-.188,.729,-.216]]){
    pipe([[0,.415,0],[x*.51,y*.83,z-.032],[x,y,z]],.019,'wood');
    pebble(.154,.126,.153,x,y,z,'sage');
    pebble(.100,.092,.101,x+.06,y+.043,z-.083,'finish');
   }
  }else{
   const reeds=q==='reed',snake=q==='snake';
   oval(.275,.289,.269,0,.169,0,'finish','y',16,.73);
   oval(.226,.016,.228,0,.315,0,'wood');
   if(reeds){
    for(let i=0;i<10;i++){
     const a=i*2.39996,x=Math.cos(a)*(.19+(i%3)*.021),z=Math.sin(a)*(.23+(i%2)*.021);
     pipe([[0,.313,0],[x*.51,.562,z*.52],[x,.873+(i%3)*.03,z]],.012,'sage');
     pebble(.035,.059,.034,x,.900+(i%3)*.018,z,'accent');
    }
   }else if(snake){
    for(let i=0;i<8;i++){
     const a=i*2.39996;const x=Math.sin(a)*.194,z=Math.cos(a)*.157;
     pebble(.069,.319+(i%2)*.024,.055,x,.638+(i%2)*.020,z,'sage',.21*Math.cos(a));
    }
   }else{
    for(let i=0;i<6;i++){
     const a=i*2.39996,x=Math.sin(a)*.235,z=Math.cos(a)*.216,y=.644+(i%3)*.072;
     bar([0,.32,0],[x,y,z],.014,'sage');
     pebble(.123,.104,.156,x,y+.059,z,'sage',i%2?.27:-.27);
     for(const sign of [-1,1])pebble(.079,.050,.088,x+sign*.086,y+.042,z+.002,'sage',sign*.37);
    }
   }
  }
 },
 architecture({box,oval,ring,pebble,bar},q){
  if(q==='framed-print'){
   for(const x of [-.28,.28])bar([x,.028,-.32],[x,.798,-.079],.023,'wood');
   box(.925,.761,.088,0,.590,-.003,'wood',.016);
   box(.818,.657,.021,0,.598,.052,'linen',.005);
   box(.689,.277,.013,0,.449,.071,'accent');
   oval(.111,.127,.015,.167,.737,.073,'finish','z',24);
   box(.687,.087,.013,0,.644,.076,'sage');
  }else if(q==='clock-pedestal'){
   oval(.333,.089,.316,0,.061,0,'wood');
   box(.367,.591,.232,0,.344,0,'finish',.040);
   oval(.302,.211,.214,0,.746,.089,'wood','z',21);
   oval(.242,.167,.028,0,.751,.220,'linen','z',21);
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    pebble(.016,.017,.007,.203*Math.cos(a),.751+.139*Math.sin(a),.238,'dark');
   }
   for(const [x,y] of [[.066,.792],[-.090,.819]])bar([0,.751,.244],[x,y,.244],.010,'dark');
  }else if(q==='sculptural-fountain'){
   oval(.442,.131,.417,0,.084,0,'finish');oval(.364,.035,.351,0,.161,0,'screen');
   oval(.139,.545,.157,0,.392,0,'linen','y',9,.78);
   oval(.289,.077,.278,0,.661,0,'linen','y',22,.72);
   oval(.216,.020,.210,0,.706,0,'glass','y');
   pebble(.127,.234,.128,0,.759,0,'finish',.22);
  }else{
   for(const x of [-.389,.389])box(.146,.058,.913,x,.035,0,'wood',.011);
   for(const x of [-.436,.436])box(.065,.878,.397,x,.481,0,'finish',.011);
   box(.926,.069,.393,0,.939,0,'finish',.012);
   if(q==='inward-door'){
    box(.774,.838,.186,0,.474,-.012,'wood',.021);
    for(const y of [.304,.648])box(.639,.233,.091,0,y,.103,'finish',.013);
    oval(.051,.051,.111,.274,.472,.192,'glint','z');
   }else if(q==='picture-window'||q==='glass-block-screen'){
    const glassBlocks=q.includes('block');
    box(.820,.375,.121,0,.271,0,'wood',.011);
    box(.778,.468,.034,0,.704,0,'glass');
    for(const x of glassBlocks?[-.223,0,.223]:[0])box(.033,.468,.049,x,.702,.025,'linen');
    for(const y of glassBlocks?[.547,.642,.750,.836]:[.714])box(.778,.024,.055,0,y,.024,'linen');
   }else{
    box(.804,.830,.264,0,.487,0,'linen');
    for(const x of [-.309,-.103,.103,.309])box(.019,.705,.120,x,.502,.156,'finish');
    box(.809,.101,.090,0,.152,.167,'wood');
   }
  }
 },
 outdoor({def,box,oval,ring,feet,pipe,bar,pebble},q){
  if(q==='planter-box'){
   box(.892,.478,.842,0,.264,0,'wood',.028);
   box(.935,.072,.885,0,.523,0,'finish',.014);
   for(const z of [-.419,.419])for(let n=0;n<4;n++)box(.857,.062,.019,0,.124+n*.101,z,'finish');
   box(.789,.018,.730,0,.561,0,'dark');
   for(let i=0;i<6;i++){
    const x=-.309+i*.124;
    pebble(.103,.201-(i%3)*.026,.154,x,.736+(i%2)*.039,.119-(i%3)*.117,'sage');
   }
  }else if(q==='firepit'){
   oval(.334,.095,.319,0,.063,0,'dark','y',14);
   oval(.453,.290,.447,0,.245,0,'finish','y',15,.72);
   oval(.367,.037,.354,0,.403,0,'dark');
   ring(.375,.037,.358,0,.426,0,'glint',true);
   for(const a of [-.71,.25,.83])box(.433,.081,.146,0,.505,0,'wood',.015,a*.17);
   for(let j=0;j<4;j++)pebble(.060,.234+(j%2)*.067,.059,-.122+j*.08,.649+(j%2)*.035,0,'shade',.17-j*.11);
  }else if(q==='yard-swing'){
   for(const x of [-.385,.385]){
    bar([x,.029,-.373],[x,.911,-.030],.028,'wood');
    bar([x,.029,.373],[x,.911,-.030],.028,'wood');
   }
   box(.882,.071,.103,0,.923,-.029,'wood',.012);
   const y=(def.seatY??def.h*.315)/def.h;
   for(const x of [-.287,.287])pipe([[x,.892,-.023],[x,.596,.003],[x,y-.055,.049]],.016);
   box(.725,.117,.663,0,y-.057,.057,'finish',.026);
   box(.701,.267,.108,0,y+.105,-.194,'wood',.023);
  }else if(q==='popup-cart'){
   for(const x of [-.364,.364])oval(.059,.157,.135,x,.164,.242,'dark','x');
   box(.879,.381,.790,0,.435,0,'finish',.030);
   box(.938,.048,.882,0,.643,0,'wood',.013);
   for(const x of [-.371,.371])for(const z of [-.318,.317])bar([x,.647,z],[x,.917,z],.016,'glint');
   for(let i=0;i<7;i++)box(.131,.076,.897,-.396+i*.132,.949,0,i%2?'linen':'accent',.011);
  }else{
   const top=q==='picnic-bench'?.941:.697;
   feet(top-.041,.378,.331,'wood',true);
   for(let i=0;i<5;i++)box(.932,.070,.161,0,top,-.346+i*.173,'finish',.011);
   if(q==='picnic-bench'){
    const y=(def.seatY??def.h*.545)/def.h;
    for(const z of [-.354,.354]){
     box(.924,.083,.220,0,y-.043,z,'wood',.014);
     for(const x of [-.350,.350])bar([x,.029,z],[x,y-.064,z],.026,'wood');
    }
   }else{
    bar([0,.678,0],[0,.962,0],.026,'dark');
    oval(.466,.099,.468,0,.941,0,'accent','y',12,.89);
    for(let n=0;n<7;n++){
     const a=n*Math.PI*2/7;
     bar([0,.973,0],[.437*Math.cos(a),.896,.442*Math.sin(a)],.011,'linen');
    }
   }
  }
 },
 surface({box},q){
  // These are removable decorative floor coverings. No room layout or
  // collision geometry is modified by the renderer.
  box(.983,.52,.983,0,.27,0,'dark',.008);
  const n=q.includes('check')?8:6;
  for(let x=0;x<n;x++)for(let z=0;z<n;z++){
   const key=(x+z)%2?(q.includes('check')?'linen':'wood'):'finish';
   box(.964/n,.420,.964/n,((x+.5)/n-.5)*.973,.785,((z+.5)/n-.5)*.973,key);
  }
 },
};
