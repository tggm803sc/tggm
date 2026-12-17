import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Each prop is built at real metres, front toward +Z. A finish owns its
 * materials (including every ghost), and structural pieces share opaque
 * draws. Motion/power markers survive batching for live mode.
 */
export function createTggNightVisual(def, {wood,fabric,linen,legs}={}) {
 if(!def?.shape?.startsWith('tgg-night-'))return null;
 const {w,d,h}=def;
 const group=new THREE.Group();group.name=def.shape;
 const key=def.shape.slice(10);
 const bins=new Map();
 const mat=(name,color,roughness=.68,metalness=0)=>{
  const m=new THREE.MeshStandardMaterial({color,roughness,metalness});
  m.name='tgg-night-'+name;
  return m;
 };
 const emitter=(name,color,intensity=.68)=>{
  const m=mat(name,color,.39,.04);
  m.emissive.setHex(color);m.emissiveIntensity=intensity;
  m.userData.nightGlow=true;return m;
 };
 const surface=wood??mat('wood',def.color,.65);
 const textile=fabric??mat('textile',def.color,.91);
 const cream=linen??mat('linen',0xded6c3,.86);
 const feet=legs??mat('frame',0x34373a,.52,.17);
 const ink=mat('black',0x242832,.55,.11), rubber=mat('rubber',0x171b20,.93);
 const silver=mat('steel',0xa4abb0,.38,.58), brass=mat('bronze',0xb38a55,.33,.55);
 const blue=mat('glass-blue',0x345365,.23,.28), glass=mat('tinted-glass',0x88c5d0,.22,.07);
 glass.transparent=true;glass.opacity=.35;glass.depthWrite=false;
 const weave=mat('woven-dark',0x393947,.98), walnut=mat('warm-walnut',0x715740,.68);
 const teal=emitter('teal',0x65d8db), violet=emitter('violet',0xc180ff);
 const amber=emitter('amber',0xffb367), pink=emitter('pink',0xf076ad);
 const white=emitter('white-screen',0xc9e5f0,.40);
 const picture=def.use==='watch'?emitter('picture',0x345365,.36):null;
 const red=mat('grill-enamel',0x974a40,.52,.18), leaf=mat('foliage',0x54794c,.85);
 let target=group;
 let pivot=[0,0,0];
 function add(g,m,x,y,z,rx=0,ry=0,rz=0){
  g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);
  g.translate((x-pivot[0])*w,(y-pivot[1])*h,(z-pivot[2])*d);
  if(!bins.has(target))bins.set(target,new Map());
  const materials=bins.get(target);
  if(!materials.has(m))materials.set(m,[]);
  const flat=g.index?g.toNonIndexed():g;
  if(flat!==g)g.dispose();
  materials.get(m).push(flat);
 }
 const b=(a,c,e,x,y,z,m=surface,rotation=0)=>
  add(new THREE.BoxGeometry(a*w,c*h,e*d),m,x,y,z,0,rotation);
 const round=(a,c,e,x,y,z,m=surface,rad=.042,rz=0)=>
  add(new RoundedBoxGeometry(a*w,c*h,e*d,2,Math.min(rad,a*w*.21,c*h*.23,e*d*.22)),m,x,y,z,0,0,rz);
 const disk=(rx,rz,length,x,y,z,m=surface,count=20)=>
  add(new THREE.CylinderGeometry(1,1,length*h,count).scale(rx*w,1,rz*d),m,x,y,z);
 const front=(rx,ry,length,x,y,z,m=surface,count=20)=>
  add(new THREE.CylinderGeometry(1,1,length*d,count).scale(rx*w,1,ry*h),m,x,y,z,Math.PI/2);
 const sphere=(rx,ry,rz,x,y,z,m=surface,rxAngle=0,ryAngle=0,rzAngle=0)=>
  add(new THREE.SphereGeometry(1,12,8).scale(rx*w,ry*h,rz*d),m,x,y,z,rxAngle,ryAngle,rzAngle);
 const torus=(rx,ry,tube,x,y,z,m=surface,tilt=0,rotation=0,count=30)=>{
  const g=new THREE.TorusGeometry(1,tube,7,count).scale(rx*w,ry*h,Math.min(rx*w,ry*h));
  add(g,m,x,y,z,tilt,rotation);
 };
 const wire=(a,p,r,m=feet)=>{
  const v=new THREE.Vector3((p[0]-a[0])*w,(p[1]-a[1])*h,(p[2]-a[2])*d);
  if(v.lengthSq()<1e-8)return;
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.clone().normalize());
  add(new THREE.CylinderGeometry(r,r,v.length(),7).applyQuaternion(q),m,
   (p[0]+a[0])/2,(p[1]+a[1])/2,(p[2]+a[2])/2);
 };
 function motion(name,x,y,z,parts){
  const previous=target, home=pivot;
  target=new THREE.Group();target.name='tgg-night-'+name;target.userData.nightMotion=name;
  target.position.set(x*w,y*h,z*d);previous.add(target);
  pivot=[x,y,z];parts();
  target=previous;pivot=home;
 }
 const corners=(height,dx=.40,dz=.36,thick=.055,material=feet)=>{
  for(const x of [-dx,dx])for(const z of [-dz,dz])b(thick,height,thick,x,height/2,z,material);
 };
 const deck=(y=.86)=>{
  corners(y-.06,.415,.37,.063);
  b(.91,.058,.85,0,y-.039,0,surface);
  b(.79,.028,.68,0,.24,0,feet);
 };
 const screen=(sw,sh,x,y,z)=>{
  round(sw,sh,.067,x,y,z,ink,.020);
  b(sw*.95,sh*.91,.013,x,y,z+.039,picture||blue);
  b(sw*.91,sh*.049,.005,x,y+sh*.357,z+.049,teal);
  b(sw*.26,sh*.047,.005,x-sw*.26,y+sh*.23,z+.049,white);
  for(let i=0;i<6;i++)b(sw*.064,(.058+i%3*.041)*sh,.005,
   x-sw*.32+i*sw*.123,y-sh*.18+i%3*.015,z+.05,i%2?violet:teal);
 };
 const sneaker=(x,y,z,tone)=>{
  round(.29,.019,.42,x,y,z,cream,.018);
  round(.255,.06,.37,x,y+.035,z,tone,.028);
  round(.193,.072,.215,x-.032,y+.059,z-.018,tone,.024);
  for(let i=0;i<4;i++)b(.106,.008,.026,x+.025,y+.068+i*.005,z+.068-i*.036,cream);
 };
 const buttons=(x,y,z,cols,rows,sizeX=.036,sizeY=.038,dx=.054,dy=.046)=>{
  for(let r=0;r<rows;r++)for(let j=0;j<cols;j++)
   round(sizeX,sizeY,.021,x+j*dx,y+r*dy,z,((r+j)%5===0?teal:silver),.008);
 };
 const drawer=(x,y,z,ww=.84,hh=.12)=>{
  round(ww,hh,.049,x,y,z,ink,.008);
  b(ww*.35,.019,.025,x,y+.048,z+.035,silver);
 };
 const slat=(n,y,t=.84,m=surface)=>{
  for(let i=0;i<n;i++)b(.82,.028,t/n,0,y,-t/2+(i+.5)*t/n,m);
 };


 switch(key){
 case 'wrap-sectional':{
  const s=def.seatY/h;
  corners(.14,.41,.36,.065);
  round(.965,.30,.63,0,.27,-.158,textile);
  round(.39,.27,.94,.264,.25,.019,textile);
  for(let i=0;i<3;i++){
   const x=-.326+i*.264;
   round(.234,.145,i===2?.755:.51,x,s-.075,i===2?.036:-.134,textile,.060);
   round(.219,.34,.174,x,.728,-.29,textile,.048);
   wire([x-.100,s+.002,.087],[x+.10,s+.002,.087],.004,cream);
  }
  for(const x of [-.438,.434])round(.12,.211,.55,x,.586,-.15,textile,.069);
  for(const x of [-.326,.216])round(.154,.217,.202,x,.712,-.188,x<0?walnut:cream,.054,x*.48);
  break;}
 case 'canopy-bed':{
  corners(.155,.438,.415,.09);
  round(.99,.109,.978,0,.14,0,surface);
  round(.92,.098,.91,0,.238,0,cream,.07);
  round(.89,.047,.72,0,.303,.095,textile,.057);
  round(.89,.028,.184,0,.325,.31,walnut,.032);
  for(const x of [-.25,.25])round(.37,.052,.179,x,.301,-.301,cream,.064);
  round(.89,.305,.053,0,.302,-.44,textile,.03);
  for(const x of [-.45,.45])for(const z of [-.451,.451])b(.082,.90,.067,x,.45,z,surface);
  for(const z of [-.451,.451])b(.97,.042,.069,0,.968,z,surface);
  for(const x of [-.45,.45]){
   b(.084,.042,.88,x,.968,0,surface);
   b(.043,.012,.86,x,.937,0,violet);
  }
  b(.827,.012,.031,0,.937,.45,teal);
  break;}
 case 'studio-chair':{
  const s=def.seatY/h;
  wire([0,.061,0],[0,s-.035,0],.035,silver);
  for(let i=0;i<5;i++){
   const a=i*Math.PI*2/5,x=.38*Math.cos(a),z=.38*Math.sin(a);
   wire([0,.092,0],[x,.053,z],.021,feet);
   round(.113,.055,.112,x,.033,z,rubber,.015);
  }
  round(.76,.117,.72,0,s-.057,-.036,textile,.051);
  round(.59,.482,.123,0,.657,-.309,ink,.058);
  round(.49,.103,.179,0,.936,-.267,textile,.036);
  for(let i=0;i<7;i++)b(.46,.014,.032,0,.491+i*.043,-.23,feet);
  for(const x of [-.40,.40]){
   wire([x,s-.027,-.026],[x,.614,-.026],.016,silver);
   round(.096,.036,.444,x,.621,.014,rubber);
  }
  break;}
 case 'theater-recliner':{
  const s=def.seatY/h;
  round(.83,.235,.80,0,.135,-.009,ink);
  round(.62,.144,.62,0,s-.078,.013,textile,.07);
  round(.63,.512,.238,0,.691,-.310,textile,.081,.03);
  round(.47,.17,.255,0,.875,-.283,textile,.064);
  for(const x of [-.381,.381]){
   round(.215,.36,.76,x,.345,-.036,textile,.07);
   disk(.069,.047,.027,x,.532,.224,ink);
  }
  round(.55,.152,.202,0,.209,.354,textile,.043);
  b(.025,.026,.048,.481,.413,.265,amber);
  break;}
 case 'ottoman':
  corners(.13,.375,.34,.093,walnut);
  round(.97,.57,.956,0,.368,0,textile,.072);
  round(.99,.258,.963,0,.862,0,textile,.075);
  for(let i=-2;i<=2;i++)b(.0018,.012,.85,i*.16,.991,0,weave);
  b(.24,.051,.02,0,.608,.485,brass);
  break;
 case 'patio-lounger':
 case 'garden-bench':{
  const chaise=key==='patio-lounger',s=def.seatY/h;
  corners(s-.04,.387,.394,.075,surface);
  if(chaise){
   for(let i=0;i<11;i++)b(.887,.065,.061,0,s-.032,-.11+i*.052,surface);
   for(let i=0;i<7;i++)wire([-.43,s+i*.065,-.115-i*.052],[.43,s+i*.065,-.115-i*.052],.027,surface);
   for(const x of [-.428,.428])wire([x,s-.02,.41],[x,.88,-.44],.025,feet);
  }else{
   slat(8,s-.021,.87);
   for(let i=0;i<5;i++)b(.87,.087,.094,0,.521+i*.092,-.365,surface);
   for(const x of [-.423,.423]){
    b(.101,.467,.109,x,.710,-.364,surface);
    round(.119,.079,.75,x,.707,-.009,feet,.017);
   }
  }
  break;}
 case 'waterfall-island':
  round(.992,.065,.987,0,.966,0,cream,.018);
  for(const x of [-.464,.464])round(.069,.939,.98,x,.47,0,cream,.020);
  b(.80,.819,.76,0,.49,-.023,surface);
  for(let i=-2;i<=2;i++)b(.029,.708,.029,i*.152,.463,.37,walnut);
  for(const y of [.39,.77])drawer(0,y,-.427,.72,.15);
  b(.81,.015,.019,0,.904,.414,amber);
  break;
 case 'lift-coffee':
  corners(.25,.369,.354,.075,walnut);
  round(.965,.617,.922,0,.535,0,surface,.043);
  round(.989,.126,.98,0,.937,0,walnut,.023);
  b(.016,.025,.927,-.234,.989,0,ink);
  b(.20,.041,.025,0,.764,.473,brass);
  break;
 case 'hex-side':{
  disk(.49,.49,.10,0,.949,0,brass,6);
  disk(.455,.455,.057,0,.919,0,cream,6);
  for(let i=0;i<3;i++){
   const a=i*2*Math.PI/3;
   wire([Math.cos(a)*.20,.899,Math.sin(a)*.20],[Math.cos(a)*.389,.028,Math.sin(a)*.389],.018,feet);
  }
  disk(.243,.243,.045,0,.222,0,surface,6);
  break;}
 case 'bistro-table':
  disk(.494,.494,.062,0,.965,0,surface);
  for(let i=0;i<3;i++){
   const a=i*2*Math.PI/3;
   wire([0,.86,0],[Math.cos(a)*.385,.03,Math.sin(a)*.385],.022,feet);
  }
  for(const x of [-.3,-.2,-.1,0,.1,.2,.3])for(const z of [-.3,-.2,-.1,0,.1,.2,.3]){
   if(x*x+z*z<.135)disk(.016,.016,.005,x,.998,z,ink,8);
  }
  break;
 case 'broadcast-desk':
  corners(.757,.422,.393,.06);
  round(.983,.062,.961,0,.776,0,surface,.025);
  round(.80,.065,.346,0,.967,-.289,walnut,.019);
  for(const x of [-.332,.332])b(.063,.155,.27,x,.888,-.285,feet);
  b(.32,.047,.036,.266,.838,-.14,teal);
  b(.079,.385,.073,-.35,.541,-.369,ink);
  break;
 case 'console-shelf':
  corners(.18,.393,.392,.07);
  round(.979,.81,.951,0,.583,0,walnut,.026);
  b(.315,.473,.045,0,.551,.473,ink);
  b(.311,.036,.050,0,.54,.465,silver);
  for(const x of [-.326,.326]){
   round(.278,.615,.04,x,.535,.477,surface,.012);
   b(.13,.02,.032,x,.536,.478,brass);
  }
  b(.82,.019,.029,0,.197,.46,amber);
  break;
 case 'record-crate':
  corners(.42,.367,.369,.067,feet);
  b(.96,.083,.953,0,.435,0,surface);
  for(const x of [-.44,.44])b(.09,.39,.958,x,.634,0,surface);
  for(const z of [-.446,.446])b(.84,.235,.07,0,.533,z,walnut);
  for(let i=0;i<13;i++){
   const z=-.36+i*.056;
   b(.72,.39,.024,0,.731,z,[ink,pink,blue,cream,walnut][i%5]);
   b(.38,.05,.016,-.073,.83,z+.017,silver);
  }
  break;
 case 'vocal-suite':{
  b(.964,.026,.952,0,.014,0,ink);
  b(.955,.035,.949,0,.978,0,ink);
  b(.946,.930,.069,0,.495,-.448,weave);
  for(const x of [-.463,.463]){
   b(.061,.918,.954,x,.490,0,feet);
   b(.046,.018,.867,x-x*.20,.926,-.014,teal);
  }
  for(let i=0;i<7;i++)for(let j=0;j<4;j++)
   b(.205,.092,.031,-.325+j*.218,.20+i*.103,-.404,i%2?ink:textile);
  motion('booth-door',-.41,.028,.434,()=>{
   for(const x of [-.409,.409])b(.045,.931,.036,x,.494,.445,feet);
   for(const y of [.072,.340,.934])b(.829,.033,.04,0,y,.446,feet);
   b(.789,.573,.014,0,.637,.448,glass);
   b(.793,.225,.022,0,.194,.449,textile);
   b(.036,.078,.029,.341,.441,.478,silver);
  });
  disk(.181,.154,.022,0,.053,.043,feet);
  wire([0,.069,.044],[0,.666,.025],.014,silver);
  wire([0,.658,.025],[.159,.707,-.124],.010,silver);
  round(.050,.087,.095,.157,.707,-.125,ink,.017);
  front(.076,.049,.018,.156,.680,-.017,rubber);
  for(let i=0;i<5;i++)b(.115,.004,.006,.156,.652+i*.013,-.003,silver);
  break;}
 case 'midi-station':{
  deck(.86);
  round(.966,.092,.935,0,.904,0,ink,.025);
  const n=29;
  for(let i=0;i<n;i++){
   const x=-.443+i*.886/(n-1);
   b(.027,.022,.440,x,.965,.23,cream);
   if(i<n-1&&i%7!==2&&i%7!==6)b(.017,.038,.23,x+.013,.982,.123,rubber);
  }
  for(let i=0;i<9;i++)disk(.017,.032,.029,-.38+i*.092,.978,-.310,(i%4===0?brass:silver),12);
  b(.165,.016,.157,.333,.966,-.303,blue);
  for(let i=0;i<4;i++)b(.024,.016,.102,.278+i*.029,.979,-.303,teal);
  break;}
 case 'dj-decks':{
  deck(.851);
  round(.98,.108,.97,0,.876,0,ink,.027);
  for(const x of [-.308,.308]){
   disk(.172,.387,.045,x,.950,0,silver,28);
   motion(x<0?'deck-left':'deck-right',x,.974,0,()=>{
    disk(.147,.348,.020,x,.973,0,rubber,24);
    disk(.052,.096,.003,x,.985,0,x<0?violet:pink,18);
   });
   for(const r of [.075,.108,.125]) {
    add(new THREE.TorusGeometry(r*w,.0026,5,30),silver,x,.987,0,Math.PI/2);
   }
   disk(.013,.03,.024,x,.988,0,silver,12);
   wire([x+.141,.969,-.312],[x+.078,.978,-.124],.006,brass);
   wire([x+.078,.978,-.124],[x+.117,.982,.027],.005,brass);
  }
  for(let i=0;i<5;i++) {
   disk(.013,.022,.027,-.111+i*.054,.973,-.266,brass,12);
   b(.012,.014,.17,-.088+i*.045,.979,.118,blue);
   b(.024,.009,.048,-.088+i*.045,.989,.105+i%3*.026,silver);
  }
  b(.18,.012,.022,0,.982,-.11,teal);
  break;}
 case 'wide-tv':
  round(.99,.235,.965,0,.138,0,walnut,.027);
  corners(.039,.433,.407,.071,feet);
  for(const x of [-.42,.42])b(.055,.24,.11,x,.274,-.244,feet);
  screen(.977,.65,0,.662,-.14);
  round(.722,.054,.193,0,.283,.22,ink,.018);
  for(const x of [-.258,.258])front(.041,.019,.010,x,.283,.314,feet,14);
  b(.015,.008,.014,0,.283,.319,teal);
  break;
 case 'game-console':
  corners(.75,.399,.365,.071,surface);
  round(.95,.056,.882,0,.785,0,surface,.021);
  b(.78,.037,.722,0,.261,0,feet);
  round(.65,.153,.633,-.035,.883,-.05,ink,.024);
  b(.556,.026,.57,-.055,.963,-.052,silver);
  b(.587,.016,.023,-.045,.870,.277,violet);
  motion('game-lid',-.044,.966,-.30,()=>{
   round(.489,.035,.375,-.044,.975,-.119,feet,.007);
   disk(.073,.101,.005,-.044,.994,-.116,teal,16);
  });
  for(const x of [-.352,.351]){
   round(.212,.053,.266,x,.838,.239,cream,.025);
   for(const dir of [-1,1])sphere(.038,.035,.089,x+dir*.067,.836,.246,ink,.40);
   for(const t of [-.052,.052])disk(.024,.031,.024,x+t,.882,.217,feet,12);
  }
  break;
 case 'arcade-upright':
  round(.974,.591,.982,0,.297,-.008,surface,.042);
  round(.949,.489,.855,0,.724,-.047,surface,.048);
  b(.88,.398,.074,0,.745,.361,ink);
  screen(.79,.272,0,.741,.394);
  round(.949,.100,.945,0,.945,-.005,ink,.020);
  b(.82,.064,.024,0,.943,.457,pink);
  for(const x of [-.355,.355])b(.071,.323,.029,x,.391,.481,violet);
  round(.90,.072,.637,0,.475,.159,ink,.017);
  wire([-.29,.504,.242],[-.29,.548,.242],.013,silver);
  sphere(.057,.018,.048,-.29,.561,.242,amber);
  for(let i=0;i<4;i++)disk(.036,.038,.012,.048+i*.090,.519,.26,i%2?teal:pink,12);
  b(.20,.15,.028,.006,.295,.485,feet);
  b(.038,.067,.02,.024,.313,.487,brass);
  break;
 case 'drum-pads':
  deck(.83);
  round(.976,.121,.943,0,.890,0,ink,.027);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   round(.144,.023,.136,-.224+j*.152,.969,-.055+i*.152,
    [teal,violet,amber,pink][i],.008);
  }
  for(let i=0;i<5;i++)disk(.030,.042,.03,-.337+i*.136,.972,-.325,i%2?silver:brass,14);
  b(.126,.015,.414,.328,.969,.122,blue);
  break;
 case 'rack-unit':
  corners(.126,.392,.392,.102,rubber);
  round(.983,.879,.953,0,.55,0,feet,.055);
  for(let i=0;i<7;i++){
   const y=.189+i*.114;
   b(.885,.102,.061,0,y,.449,i%2?silver:ink);
   for(const x of [-.358,-.244,.311])front(.028,.021,.022,x,y,.489,i%2?brass:feet,12);
   b(.239,.030,.019,.061,y,.489,i%2?blue:teal);
   for(let j=0;j<4;j++)b(.025,.018,.012,-.010+j*.045,y,.493,i%2?amber:violet);
  }
  break;
 case 'headphone-post':
  disk(.44,.45,.046,0,.024,0,feet);
  wire([0,.046,0],[0,.838,0],.020,silver);
  round(.88,.113,.719,0,.578,.034,surface,.018);
  round(.71,.092,.585,0,.652,.050,ink,.014);
  front(.09,.032,.031,.150,.650,.366,brass,14);
  b(.21,.014,.024,-.17,.651,.373,teal);
  torus(.299,.084,.086,0,.900,.020,rubber);
  for(const x of [-.310,.310]){
   round(.168,.126,.31,x,.844,.018,ink,.024);
   b(.14,.018,.235,x,.779,.023,rubber);
  }
  break;
 case 'led-ring':
  for(let j=0;j<3;j++){
   const t=j*Math.PI*2/3+.20;
   wire([0,.449,0],[Math.cos(t)*.417,.026,Math.sin(t)*.419],.013,feet);
   round(.083,.044,.087,Math.cos(t)*.419,.022,Math.sin(t)*.419,rubber,.01);
  }
  wire([0,.401,0],[0,.818,0],.016,silver);
  torus(.398,.116,.108,0,.868,.079,ink);
  torus(.380,.111,.070,0,.868,.118,white);
  wire([0,.780,0],[0,.859,.119],.012,feet);
  round(.194,.041,.095,0,.861,.105,ink,.009);
  break;
 case 'double-fridge':
  round(.99,.990,.893,0,.498,-.05,silver,.035);
  b(.957,.071,.869,0,.041,-.051,ink);
  b(.877,.638,.05,0,.622,.409,cream);
  for(let i=0;i<4;i++)b(.758,.016,.51,0,.402+i*.139,.132,glass);
  for(const side of [-1,1]){
   motion(side<0?'fridge-left':'fridge-right',side*.459,.30,.371,()=>{
    round(.457,.649,.101,side*.233,.67,.405,silver,.028);
    round(.025,.266,.061,side*.062,.635,.469,ink,.014);
    if(side<0){
     group.userData.display='Water dispenser';
     b(.194,.214,.018,-.245,.654,.470,ink);
     b(.156,.027,.012,-.245,.729,.483,teal);
     b(.161,.026,.023,-.245,.57,.480,blue);
    }
   });
  }
  motion('fridge-drawer',0,.195,.390,()=>{
   round(.925,.277,.114,0,.180,.401,silver,.024);
   round(.605,.023,.055,0,.286,.470,ink,.012);
  });
  break;
 case 'bbq-cart':
  for(const x of [-.395,.395]) {
   wire([x,.174,-.353],[x,.514,-.353],.026,silver);
   wire([x,.175,.353],[x,.505,.353],.026,silver);
  }
  b(.65,.041,.785,0,.223,.012,surface);
  for(const x of [-.403,.403])front(.048,.090,.077,x,.102,.345,rubber,18);
  round(.666,.287,.85,0,.595,0,red,.052);
  for(const x of [-.384,.384])round(.221,.051,.681,x,.768,.029,surface,.018);
  b(.596,.067,.072,0,.685,.431,ink);
  for(let i=0;i<4;i++)front(.030,.026,.023,-.205+i*.137,.687,.479,brass,12);
  for(let i=0;i<12;i++)b(.015,.018,.714,-.273+i*.050,.763,0,ink);
  motion('bbq-lid',0,.771,-.348,()=>{
   round(.654,.225,.813,0,.883,-.016,red,.062);
   round(.336,.025,.066,0,.879,.430,silver,.014);
   front(.045,.033,.030,0,.930,.395,silver,14);
  });
  break;
 case 'espresso-cart':
  corners(.606,.404,.394,.083,surface);
  b(.924,.073,.908,0,.632,0,walnut);
  b(.70,.031,.73,0,.239,.02,feet);
  round(.709,.322,.737,0,.820,-.057,silver,.029);
  b(.611,.101,.031,0,.867,.324,blue);
  for(const x of [-.210,.210])front(.032,.022,.015,x,.867,.349,teal,14);
  b(.504,.040,.452,0,.691,.188,ink);
  for(const x of [-.14,.14]){
   disk(.084,.091,.026,x,.725,.248,cream);
   disk(.055,.063,.083,x,.77,.236,cream,14);
  }
  wire([.240,.851,.321],[.29,.714,.289],.012,brass);
  b(.73,.021,.713,0,.989,-.013,feet);
  break;
 case 'induction-range':
  round(.985,.980,.915,0,.498,-.024,silver,.024);
  b(.952,.035,.914,0,.982,-.027,ink);
  for(const x of [-.264,.248])for(const z of [-.23,.234]) {
   disk(.161,.142,.009,x,.991,z,feet);
   add(new THREE.TorusGeometry(.143*w,.0035,6,23),red,x,.993,z,Math.PI/2);
  }
  b(.901,.113,.065,0,.875,.460,ink);
  for(let i=0;i<5;i++)front(.033,.024,.024,-.301+i*.15,.883,.486,i===2?amber:silver,14);
  motion('oven-door',0,.225,.462,()=>{
   round(.888,.524,.089,0,.480,.446,ink,.018);
   b(.779,.348,.012,0,.480,.490,blue);
   b(.735,.026,.018,0,.679,.487,silver);
  });
  break;
 case 'beverage-cooler':
  round(.982,.982,.945,0,.491,-.022,ink,.024);
  b(.823,.661,.014,0,.554,.464,blue);
  for(const y of [.299,.515,.731]){
   b(.798,.025,.038,0,y,.461,silver);
   for(let i=0;i<5;i++)b(.118,.11,.017,-.265+i*.129,y+.06,.48,[teal,amber,pink,cream][i%4]);
  }
  for(const x of [-.425,.425])b(.079,.748,.020,x,.56,.488,silver);
  b(.899,.059,.02,0,.921,.489,silver);
  b(.27,.031,.015,0,.914,.493,teal);
  for(let i=0;i<11;i++)b(.05,.025,.014,-.34+i*.068,.096,.476,feet);
  break;
 case 'platinum-plaque':
  for(const x of [-.385,.385]) {
   wire([x,.034,.406],[x*.76,.549,-.222],.018,walnut);
   wire([x,.034,-.378],[x*.76,.549,-.222],.016,walnut);
  }
  b(.83,.05,.074,0,.546,.057,walnut);
  round(.914,.478,.114,0,.751,-.064,ink,.027);
  b(.837,.421,.018,0,.751,0,silver);
  b(.777,.386,.016,0,.751,.016,blue);
  front(.321,.14,.011,-.030,.798,.033,silver,34);
  for(const r of [.24,.29,.315])torus(r,r*w/h,.008,-.03,.798,.043,feet);
  front(.092,.041,.013,-.030,.798,.045,blue,22);
  front(.025,.013,.013,-.030,.798,.055,brass,16);
  b(.437,.043,.013,0,.587,.032,brass);
  for(let i=0;i<4;i++)b(.281-i*.028,.005,.008,0,.575+i*.008,.041,ink);
  break;
 case 'sneaker-vitrine':
  corners(.085,.40,.36,.067);
  round(.987,.126,.93,0,.137,-.033,ink,.025);
  b(.914,.779,.043,0,.565,-.476,ink);
  for(const x of [-.465,.465]){
   b(.051,.763,.850,x,.569,-.037,blue);
   b(.043,.835,.028,x,.537,.458,silver);
  }
  b(.882,.748,.026,0,.559,.459,glass);
  for(const y of [.255,.495,.731]){
   b(.885,.018,.843,0,y,-.027,silver);
   b(.853,.016,.021,0,y+.019,.424,y===.495?violet:teal);
   for(const x of [-.224,.224])sneaker(x,y+.034,.07,y===.495?amber:y===.731?pink:cream);
  }
  b(.939,.043,.892,0,.958,-.030,surface);
  break;
 case 'studio-safe':
  corners(.06,.402,.401,.08,rubber);
  round(.988,.933,.868,0,.527,-.059,surface,.036);
  round(.884,.780,.04,0,.525,.401,rubber,.020);
  b(.655,.569,.065,0,.520,.389,ink);
  motion('safe-door',-.401,.534,.412,()=>{
   round(.829,.745,.107,0,.525,.427,surface,.026);
   front(.105,.096,.035,-.237,.535,.482,silver,22);
   for(const t of [0,Math.PI/3,-Math.PI/3]){
    const dx=Math.cos(t)*.114,dz=Math.sin(t)*.112;
    wire([-.237-dx,.534-dz,.475],[-.237+dx,.534+dz,.475],.009,feet);
   }
   b(.239,.279,.019,.225,.641,.490,ink);
   buttons(.143,.570,.487,3,3,.040,.048,.066,.061);
  });
  break;
 case 'rgb-totem':
  disk(.494,.49,.043,0,.023,0,ink,24);
  wire([0,.041,0],[0,.962,0],.031,feet);
  for(let i=0;i<8;i++){
   const y=.123+i*.116;
   round(.47,.096,.396,0,y,0,ink,.016);
   for(const [z,x] of [[.208,0],[-.208,0],[0,.243],[0,-.243]])
    round(z?.293:.034,.076,z?.022:.257,x,y,z,[teal,violet,pink,amber][i%4],.009);
  }
  break;
 case 'drum-lamp':
  disk(.422,.45,.041,0,.026,0,walnut);
  wire([0,.047,0],[0,.808,0],.018,brass);
  disk(.375,.411,.185,0,.857,0,amber,22);
  for(let j=0;j<24;j++){
   const t=j*Math.PI/12;
   wire([Math.cos(t)*.426,.754,Math.sin(t)*.446],
    [Math.cos(t)*.401,.953,Math.sin(t)*.424],.0065,walnut);
  }
  disk(.428,.446,.021,0,.741,0,walnut,28);
  disk(.405,.431,.021,0,.968,0,walnut,28);
  break;
 case 'fern-copper': {
  for(let i=0;i<3;i++){
   const t=i*Math.PI*2/3;
   wire([Math.cos(t)*.366,.020,Math.sin(t)*.366],[Math.cos(t)*.242,.433,Math.sin(t)*.242],.018,feet);
  }
  add(new THREE.CylinderGeometry(1,.69,.255*h,22).scale(.438*w,1,.446*d),brass,0,.434,0);
  disk(.401,.409,.024,0,.562,0,ink);
  for(let i=0;i<11;i++){
   const a=i*2.39996, reach=.32+i%3*.050;
   const tip=[Math.cos(a)*reach,.84+(i%3)*.049,Math.sin(a)*reach];
   wire([0,.564,0],tip,.006,leaf);
   for(let j=2;j<7;j++) for(const side of [-1,1]){
    const part=j/7, l=(1-part)*.085;
    const px=tip[0]*part+Math.cos(a+side*1.15)*l, py=.56+(tip[1]-.55)*part,
     pz=tip[2]*part+Math.sin(a+side*1.15)*l;
    sphere(.087-.038*part,.023,.033,px,py,pz,j%3===1?leaf:textile,0,a,side*.43);
   }
  }
  break;}
 case 'basketball-hoop':{
  round(.881,.056,.54,0,.033,-.224,ink,.027);
  for(const x of [-.346,.346])front(.046,.023,.071,x,.027,-.443,rubber,14);
  wire([0,.036,-.302],[0,.746,-.124],.048,feet);
  wire([0,.102,-.410],[0,.326,-.245],.025,silver);
  round(.934,.166,.060,0,.897,.023,blue,.025);
  b(.877,.141,.025,0,.897,.054,glass);
  for(const x of [-.249,.249])b(.022,.063,.013,x,.867,.073,cream);
  for(const y of [.836,.899])b(.51,.008,.013,0,y,.073,cream);
  torus(.254,.065,.065,0,.821,.252,red,Math.PI/2);
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6,b=a+Math.PI/8;
   for(const side of [-1,1]){
    wire([Math.cos(a)*.252,.819,.252+Math.sin(a)*.172],
     [Math.cos(b*side)*.178,.727,.251+Math.sin(b*side)*.118],.0045,cream);
   }
  }
  motion('basketball',.340,.038,.294,()=>{
   sphere(.097,.033,.085,.340,.038,.294,amber);
   torus(.097,.032,.026,.340,.038,.294,ink);
  });
  break;}
 case 'acoustic-cloud':
 case 'acoustic-tiles':
 case 'rgb-wall':
 case 'reed-partition':{
  const foam=key==='acoustic-tiles',rgb=key==='rgb-wall',divider=key==='reed-partition';
  for(const x of [-.389,.389])b(.136,.04,.927,x,.023,0,feet);
  round(.989,.936,.227,0,.507,-.188,divider?walnut:ink,.025);
  if(foam){
   for(let ix=0;ix<5;ix++)for(let iy=0;iy<8;iy++){
    const p=new THREE.ConeGeometry(.066,.075,4);
    add(p,(ix+iy)%3?weave:textile,-.37+ix*.184,.128+iy*.107,.134,Math.PI/2,0,Math.PI/4);
   }
  }else if(rgb){
   for(let ix=0;ix<3;ix++)for(let iy=0;iy<4;iy++){
    const px=-.278+ix*.278,y=.187+iy*.197;
    round(.222,.162,.173,px,y,.161,ink,.013);
    round(.174,.124,.031,px,y,.268,[teal,violet,pink,amber][(ix+iy)%4],.013);
   }
  }else{
   for(let i=0;i<14;i++){
    const x=-.447+i*.069;
    round(.043,.857,divider?.179:.26+(i*7%5)*.067,x,.511,divider?.158:.110,
     i%4===0?brass:surface,.007);
   }
  }
  break;}
 case 'dance-floor':
  b(.985,.62,.982,0,.313,0,ink);
  for(let x=0;x<6;x++)for(let z=0;z<6;z++)
   b(.160,.37,.160,-.409+x*.164,.813,-.408+z*.163,
    (x===z||x+z===5)?brass:(x*2+z)%4===0?walnut:surface);
  break;
 case 'rug-night':
  round(.985,.706,.973,0,.384,0,textile,.003);
  for(const x of [-.427,.427])b(.033,.296,.87,x,.831,0,weave);
  for(const z of [-.413,.413])b(.889,.298,.034,0,.831,z,cream);
  for(let i=-3;i<=3;i++){
   const x=i*.12;
   b(.057,.215,.068,x,.89,.015,cream,Math.PI/4);
   b(.036,.215,.044,x,.89,-.207,walnut,Math.PI/4);
   b(.036,.215,.044,x,.89,.219,walnut,Math.PI/4);
  }
  for(let i=0;i<25;i++)for(const z of [-.472,.472])b(.013,.099,.052,-.453+i*.0375,.067,z,cream);
  break;
 default:return null;
 }
 // Finish-isolated batches keep render work bounded without collapsing
 // clickable instance identity, animated pivots or LED groups.
 for(const [parent,pal] of bins)for(const [m,parts] of pal){
  const geometry=parts.length===1?parts[0]:mergeGeometries(parts,false);
  if(parts.length>1)for(const part of parts)part.dispose();
  if(!geometry)throw new Error('Invalid night prop batch: '+m.name);
  geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,m);
  mesh.castShadow=!m.transparent&&!m.userData.nightGlow;
  mesh.receiveShadow=true;
  if(m.userData.nightGlow)mesh.userData.nightEmitter=true;
  if(m===picture)mesh.name='build-power-display';
  parent.add(mesh);
 }
 return group;

}
