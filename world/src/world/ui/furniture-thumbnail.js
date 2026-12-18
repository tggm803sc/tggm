/** A tiny isometric SVG renderer for catalog thumbnails. This does not load
 * Three, allocate canvases, or build/place the actual world models. Recipes
 * are original simplified silhouettes driven by the authored shape, form,
 * envelope and actual finish. Generate only the cards the dock is showing. */
import { furnitureFinish } from '../life/furniture-room.js';

export const FURNITURE_THUMB_CACHE_LIMIT=112;
const thumbs=new Map();
const shade=(hex,weight=0)=>{
 const color=Number.parseInt(hex.slice(1),16);
 const next=[16,8,0].map(bit=>{
  const value=(color>>bit)&255;
  return Math.round(weight>0?value+(255-value)*weight:value*(1+weight)).toString(16).padStart(2,'0');
 });
 return '#'+next.join('');
};
const hex=value=>{
 if(Number.isInteger(value)&&value>=0&&value<=0xffffff)return '#'+value.toString(16).padStart(6,'0');
 if(typeof value!=='string'||!/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value))return null;
 return value.length===4?'#'+[...value.slice(1)].map(c=>c+c).join('').toLowerCase():value.toLowerCase();
};
const metric=(v,fallback)=>Number.isFinite(v)?Math.max(.025,Math.min(4,v)):fallback;
const coefficient=(v,fallback)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):fallback;
const neutral='#33404c',cream='#eadfd1',silver='#a0b6c5',glass='#516e83',dark='#202a36',led='#7aeeef';
const coreAliases={
 'lounge-chair':'chair','studio-stool':'stool','side-table':'table','two-seat-sofa':'sofa',
};
// The form captures recognisable silhouettes; variants preserve their actual
// proportions. Reusing a family recipe is intentional across thousands of
// finish combinations, not a generic placeholder icon.
function formFor(item){
 return String(item.form||item.shape||coreAliases[item.id]||item.id||'cabinet')
  .toLowerCase().replace(/^tgg-(?:night-)?|^catalog-/g,'').slice(0,90);
}

function isometric(item,finish,w,d,h,form){
 const facets=[];
 const body=finish.color;
 const mix=(hex,face)=>shade(hex,face+(face>0?(finish.metalness*.13+(1-finish.roughness)*.05):0));
 const screen=([x,y,z])=>[x*.87-z*.62,x*.36+z*.34-y*.91];
 const depth=points=>points.reduce((v,[x,y,z])=>v+x*.58+y*.69+z*.68,0)/points.length;
 const face=(points,color,angle=0,layer=0)=>{
  facets.push({points,color:mix(color,angle),z:depth(points)+layer});
 };
 function box(x,y,z,bw,bh,bd,c=body){
  if(bw<=0||bh<=0||bd<=0)return;
  const X=x-bw/2,U=x+bw/2,Y=y+bh,Z=z-bd/2,V=z+bd/2;
  face([[X,y,V],[U,y,V],[U,Y,V],[X,Y,V]],c,-.10);
  face([[U,y,V],[U,y,Z],[U,Y,Z],[U,Y,V]],c,-.33);
  face([[X,Y,Z],[U,Y,Z],[U,Y,V],[X,Y,V]],c,.25);
 }
 function prism(x,y,z,rx,rz,H,c=body,count=10,taper=1){
  const top=[],base=[];
  for(let i=0;i<count;i++){
   const a=i*Math.PI*2/count;
   base.push([x+Math.cos(a)*rx,y,z+Math.sin(a)*rz]);
   top.push([x+Math.cos(a)*rx*taper,y+H,z+Math.sin(a)*rz*taper]);
  }
  for(let i=0;i<count;i++){
   const j=(i+1)%count,a=(i+.5)*Math.PI*2/count,vis=Math.cos(a)*.58+Math.sin(a)*.68;
   if(vis>-.02)face([base[i],base[j],top[j],top[i]],c,-.25+Math.sin(a)*.14);
  }
  face(top,c,.21);
 }
 function panel(x,y,z,rx,ry,c=glass,count=12,layer=0){
  face(Array.from({length:count},(_,i)=>{
   const a=i*Math.PI*2/count;
   return [x+Math.cos(a)*rx,y+Math.sin(a)*ry,z];
  }),c,0,layer);
 }
 function line(a,b,width,c=body,layer=0){
  facets.push({points:[a,b],color:c,width,z:depth([a,b])+layer});
 }
 const accent=shade(body,.36);
 const foot=(height,depthScale=.74,widthScale=.75)=>{
  for(const x of [-w*widthScale/2,w*widthScale/2]) for(const z of [-d*depthScale/2,d*depthScale/2])
   box(x,0,z,w*.055,height,d*.06,neutral);
 };
 const table=(height=h,style='table')=>{
  const thick=Math.min(height*.19,.075);
  if(/pedestal|bistro|hex-side/.test(style)){
   prism(0,0,0,w*.31,d*.32,height*.10,neutral,8);
   prism(0,height*.08,0,w*.075,d*.09,height*.75,body,8);
   prism(0,height-thick,0,w*.49,d*.49,thick,body,style==='hex-side'?6:12);
  }else{
   foot(height-thick);
   if(/oval|coffee/.test(style))prism(0,height-thick,0,w*.49,d*.49,thick,body,12);
   else box(0,height-thick,0,w,thick,d);
  }
 };
 const framed=(y,fw,fh,depth,fill=glass,x=0,z=0)=>{
  box(x,y,z,fw,fh,depth,body);
  const s=z+depth/2+.016;
  face([[x-fw*.43,y+fh*.08,s],[x+fw*.43,y+fh*.08,s],[x+fw*.43,y+fh*.92,s],[x-fw*.43,y+fh*.92,s]],fill,.09,.45);
 };
 const details=(y=.5,count=3,onTop=false)=>{
  for(let i=0;i<count;i++){
   const x=w*((i+.5)/count-.5)*.76;
   if(onTop)prism(x,y,d*.13,w*.063,d*.09,.013,led,6);
   else panel(x,y,d*.52,w*.024,h*.021,led,8);
  }
 };
 const r=expr=>expr.test(form);
 const seatY=Number.isFinite(item.seatY)?Math.max(.19,Math.min(h,item.seatY)):h*.50;
 if(item.placement==='floor-cover'||r(/rug|checkerboard|dance-floor/)){
  box(0,0,0,w,.055,d);
  const ys=.066;
  if(r(/checker|dance/)){
   for(let x=0;x<4;x++)for(let z=0;z<4;z++)if((x+z)%2===0){
    const i=w*(x/4-.5),j=d*(z/4-.5);
    face([[i,ys,j],[i+w/4,ys,j],[i+w/4,ys,j+d/4],[i,ys,j+d/4]],cream,0,.35);
   }
  }else{
   for(const side of [-1,1])for(const rank of [.31,.39]){
    line([-w*.43,ys,side*d*rank],[w*.43,ys,side*d*rank],.024,accent,.37);
    line([side*w*rank,ys,-d*.40],[side*w*rank,ys,d*.40],.024,accent,.37);
   }
  }
 }else if(r(/sofa|sectional|seating|settee|recliner|armchair|wingback|garden-bench|studio-chair|dining-chair|patio-chair|^chair$|^bench$|sauna-bench|lounger|pouf|ottoman|cushion|^stool$/)){
  const scale=r(/sectional|settee|sofa|bench/)?2:1;
  const slat=r(/bench|dining-chair|patio/), squat=r(/stool|pouf|ottoman|cushion|^bench$/);
  const deep=r(/sectional|lounger/)?d*.72:d*.94;
  const sY=seatY-(squat ? seatY*.26 : seatY*.22);
  foot(sY);
  if(r(/pouf|stool/))prism(0,sY,0,w*.49,d*.47,seatY-sY);
  else box(0,sY,-(d-deep)/2,w,seatY-sY,deep);
  if(!squat){
   if(slat){
    for(let i=0;i<5;i++)box((i-2)*w*.163,seatY,-d*.44,w*.047,h-seatY,d*.085);
    box(0,h*.92,-d*.43,w,h*.08,d*.12);
   }else{
    const gaps=scale===1?1:3;
    for(let i=0;i<gaps;i++){
     const unit=w/gaps;
     box((i+.5)*unit-w/2,seatY,-d*.38,unit*.94,h-seatY,d*.22,body);
     box((i+.5)*unit-w/2,seatY-.012,.015,unit*.91,Math.min(.09,(h-seatY)*.33),deep*.78,accent);
    }
    if(!r(/studio-chair/))for(const x of [-w*.435,w*.435])box(x,sY,0,w*.13,(h-seatY)*.56+seatY-sY,deep,body);
    if(r(/sectional|lounger/))box(-w*.27,sY,d*.31,w*.45,seatY-sY+.008,d*.38,body);
   }
  }
 }else if(r(/bed|bunk|futon/)){
  const bunk=r(/bunk/),canopy=r(/canopy/),base=canopy?h*.24:bunk?h*.27:h*.47;
  const mattress=(y)=>{
   box(0,y-.09,0,w,.12,d);
   box(0,y+.03,0,w*.94,.10,d*.92,cream);
   box(0,y+.126,d*.12,w*.91,.056,d*.64,body);
   for(const x of [-w*.23,w*.23])box(x,y+.13,-d*.29,w*.36,.073,d*.22,shade(cream,.28));
  };
  foot(base-.09);mattress(base);
  box(0,0,-d*.46,w,canopy?h*.36:bunk?h*.99:h,d*.085);
  if(bunk||canopy){
   for(const x of [-w*.45,w*.45])for(const z of [-d*.46,d*.46])box(x,0,z,w*.057,h,d*.063,body);
   if(bunk){
    mattress(h*.81);
    for(let i=1;i<=5;i++)box(w*.41,h*i*.136,d*.50,w*.18,.045,.055,accent);
   }else {
    for(const x of [-w*.44,w*.44])box(x,h*.94,0,w*.074,h*.054,d);
    box(0,h*.93,d*.46,w,h*.053,d*.083,accent);
   }
  }
 }else if(r(/sink|shower|toilet|bath|tub/)){
  if(r(/toilet/)){
   prism(0,.04,d*.10,w*.39,d*.27,h*.35,cream,10,1.16);
   prism(0,h*.39,d*.11,w*.48,d*.35,h*.08,cream,10);
   prism(0,h*.47,d*.10,w*.32,d*.23,.016,glass,10,.90);
   box(0,h*.34,-d*.34,w*.85,h*.64,d*.28,body);
  }else if(r(/shower/)){
   box(0,0,0,w,h*.065,d,cream);
   box(-w*.43,0,0,w*.081,h,d,body);
   box(0,0,-d*.43,w,h,d*.05,glass);
   box(w*.415,h*.06,-d*.33,w*.06,h*.93,d*.07,silver);
   box(0,h*.93,d*.40,w,h*.052,d*.048,silver);
   box(w*.44,h*.12,d*.41,w*.055,h*.78,d*.042,silver);
   panel(0,h*.73,-d*.36,w*.11,h*.029,cream,8,.013);
  }else{
   if(r(/tub/))prism(0,h*.16,0,w*.50,d*.49,h*.71,body,12);
   else if(r(/pedestal/))prism(0,0,0,w*.16,d*.16,h*.71,body,10);
   else box(0,0,0,w*.96,h*.74,d*.96,body);
   prism(0,h*.78,0,w*.48,d*.48,h*.083,cream,12);
   prism(0,h*.865,0,w*.32,d*.29,.017,glass,12,.94);
   if(!r(/tub/)){
    line([0,h*.85,-d*.34],[0,h*.98,-d*.34],.021,silver,.72);
    line([0,h*.98,-d*.34],[0,h*.98,-d*.06],.021,silver,.72);
   }
  }
 }else if(r(/fridge|freezer|cooler|dish-machine|oven|stove|microwave|range|water-station|soda|espresso|platter-warmer|bbq/)){
  const cold=r(/fridge|cooler|freezer/);
  const little=r(/microwave|espresso|platter-warmer|water-station/);
  const cooking=r(/oven|range|stove|bbq/);
  if(little){
   table(h*.44);
   box(0,h*.43,-d*.07,w*.93,h*.48,d*.81);
  } else box(0,0,0,w,h,d);
  const z=d*(little?.351:.505);
  if(cold||r(/dish-machine/)){
   const bands=r(/double|fridge/)?2:1;
   for(let i=0;i<bands;i++){
    const x=(i-.5*(bands-1))*w*.46;
    box(x,h*.40,z,w*.40,h*.54,.022,r(/cooler/)?glass:accent);
    line([x+w*.12,h*.53,z+.014],[x+w*.12,h*.84,z+.014],.024,silver,.45);
   }
   if(bands===2)line([-w*.34,h*.33,z+.016],[w*.34,h*.33,z+.016],.022,neutral,.45);
  }else{
   box(-w*.13,h*.5,z,w*.62,h*.30,.025,glass);
   details(h*.85,4);
   if(cooking){
    for(const x of [-w*.25,w*.25])for(const depth of [-d*.22,d*.22])
     prism(x,h+.012,depth,w*.145,d*.16,.012,neutral,9);
   }
  }
 }else if(r(/plant|bonsai|^reed$|snake|fern|monstera|terrarium/)){
  const raised=r(/planter-box|terrarium/);
  if(raised)box(0,0,0,w*.88,h*.34,d*.83,body);
  else prism(0,0,0,w*.27,d*.29,h*.32,body,10,1.27);
  prism(0,h*.30,0,w*.29,d*.31,h*.04,neutral,10);
  const blades=r(/snake|reed/)?6:5;
  for(let i=0;i<blades;i++){
   const a=i*2.399963,wave=[.80,1,.70,.88,.63,.77][i],spread=r(/snake|reed/)?w*.17:w*.46;
   const x=Math.cos(a)*spread,z=Math.sin(a)*d*.34;
   const tip=h*wave;
   line([0,h*.30,0],[x,tip,z],.016,'#578067');
   const paw=w*(r(/reed|snake/)? .070:.17);
   face([[x-paw,tip-h*.19,z],[x,tip+h*.075,z],[x+paw,tip-h*.09,z],[x*.91,tip-h*.29,z]],i%2?'#60986a':'#437d52',.12);
  }
 }else if(r(/lamp|arc-floor|vanity-bulbs|ring|neon|totem|rgb-wall/)){
  const light=shade(body,.52);
  prism(0,0,0,w*.47,d*.47,h*.043,neutral,10);
  box(0,h*.04,0,w*.075,h*.84,d*.077,body);
  if(r(/ring/)){
   panel(0,h*.79,0,w*.48,h*.145,light,16);
   panel(0,h*.79,.017,w*.33,h*.101,dark,16,.45);
  }else if(r(/totem|rgb-wall|neon|vanity-bulbs/)){
   framed(h*.37,w*.86,h*.62,d*.13,neutral);
   for(const side of [-1,1])line([side*w*.30,h*.45,d*.08],[side*w*.30,h*.92,d*.08],.022,light,.43);
   if(r(/neon/))for(let i=0;i<5;i++)line([w*(i/8-.34),h*(i%2?.69:.61),d*.09],[w*((i+1)/8-.34),h*(i%2?.61:.69),d*.09],.022,led,.47);
  }else{
   const sx=r(/arc/)?w*.28:0;
   prism(sx,h*.78,0,w*.46,d*.44,h*.205,light,12,.72);
   if(sx)line([0,h*.77,0],[sx,h*.93,0],.029,neutral);
  }
 }else if(r(/console|station|keyboard|pad|deck|turntable|synth|drum|rack-patchbay|reel|audio|talkback|pinball|foosball|air-hockey|pool-table|dj|sampler|rack-unit|spectrum|subwoofer|speaker|arcade|display-robot|condenser|ribbon|headphone/)){
  if(r(/speaker|subwoofer/)){
   const pair=r(/speakers/)?2:1;
   for(let i=0;i<pair;i++){
    const x=pair===1?0:(i-.5)*w*.56,fw=w*(pair===1?.93:.42);
    framed(0,fw,h,d,neutral,x,0);
    panel(x,h*.32,d*.53,fw*.32,h*.19,dark,12,.41);
    panel(x,h*.32,d*.55,fw*.17,h*.10,silver,12,.45);
    panel(x,h*.72,d*.53,fw*.17,h*.105,body,10,.42);
   }
  }else if(r(/condenser|ribbon|headphone/)){
   prism(0,0,0,w*.44,d*.39,h*.035,neutral);
   line([0,.032,0],[0,h*.77,0],.026,body);
   line([0,h*.76,0],[w*.34,h*.93,-d*.08],.028,silver);
   prism(w*.34,h*.79,-d*.08,w*.18,d*.19,h*.19,body,8,.90);
  }else if(r(/upright|racing|robot/)){
   box(0,0,0,w*.91,h*.51,d);
   framed(h*.45,w*.93,h*.49,d*.68,glass,0,-d*.12);
   box(0,h*.45,d*.31,w*.88,h*.087,d*.36,accent);
   details(h*.55,3,true);
  }else{
   const wide=r(/console|station|deck|foosball|hockey|pool|table/);
   (wide?table:()=>box(0,0,0,w*.88,h*.60,d*.83))(h*.66);
   box(0,h*.66,0,w*.94,h*.24,d*.92,body);
   box(0,h*.892,0,w*.87,h*.024,d*.83,neutral);
   if(r(/deck|turntable|reel/)){
    for(const x of [-w*.23,w*.23])prism(x,h*.916,0,w*.155,d*.26,.018,dark,10);
   }else{
    const rows=r(/pad|synth|mix|patch|drum/)?3:2;
    for(let j=0;j<rows;j++)for(let i=0;i<5;i++){
     box((i-2)*w*.135,h*.918,(j-.5)*d*.19,w*.088,.025,d*.115,i%2?accent:led);
    }
   }
  }
 }else if(r(/monitor|screen|television|(?:^|-)tv$|projector|window|door|plaque|art|framed-print|clock|booth|vocal-suite|partition|tiles|wall-section|acoustic|dart/)){
  const door=r(/door|wall-section/);
  const display=r(/monitor|screen|tv|projector/);
  const booth=r(/booth|vocal-suite/),view=r(/window|glass|booth|vocal-suite/);
  if(!door){
   const base=display?h*.28:booth?h*.08:h*.18;
   box(0,0,0,w*.93,h*.055,d*.91,neutral);
   box(0,h*.055,0,w*.08,base,d*.12);
   framed(base,w*.94,h-base,d*(booth?.64:.19),view?glass:display?'#344c72':r(/plaque/)?'#6b5140':accent);
   if(booth)box(-w*.45,0,0,w*.08,h,d,body);
  }else{
   box(0,0,0,w,h,d*.77);
   for(const off of [.09,.56])box(0,h*off,d*.403,w*.72,h*.32,d*.105,accent);
   if(r(/door/))panel(w*.35,h*.47,d*.48,w*.045,h*.022,silver,10,.5);
  }
  if(r(/window/)){
   line([-w*.44,h*.58,d*.102],[w*.44,h*.58,d*.102],.025,cream,.42);
   line([0,h*.23,d*.102],[0,h*.90,d*.102],.025,cream,.42);
  }else if(r(/plaque|clock|dart/)){
   panel(0,h*.60,d*.12,w*.27,h*.16,cream,14,.48);
   panel(0,h*.60,d*.14,w*.087,h*.052,body,10,.50);
  }else if(display)line([-w*.34,h*.78,d*.12],[w*.20,h*.52,d*.12],.021,'#9cbee1',.45);
 }else if(r(/umbrella|swing|hoop|picnic|firepit|fan|fountain/)){
  if(r(/umbrella/)){
   table(h*.48,'bistro');box(0,h*.46,0,w*.035,h*.5,d*.038,neutral);
   prism(0,h*.80,0,w*.48,d*.48,h*.20,body,10,.12);
  }else if(r(/hoop/)){
   box(0,0,0,w*.58,h*.08,d*.72,neutral);
   box(0,h*.06,-d*.22,w*.07,h*.77,d*.08,body);
   framed(h*.73,w*.94,h*.26,d*.096,glass,0,-d*.22);
   prism(0,h*.77,d*.055,w*.235,d*.22,.018,'#f79065',12);
   for(const x of [-.17,0,.17])line([x*w,h*.77,d*.19],[x*w*.62,h*.63,d*.11],.013,cream,.27);
  }else if(r(/fan/)){
   prism(0,0,0,w*.29,d*.31,h*.044,neutral);
   box(0,0,0,w*.055,h*.82,d*.053,body);
   for(const side of [-1,1]){
    box(side*w*.26,h*.83,0,w*.46,h*.026,d*.15,body);
    box(0,h*.83,side*d*.25,w*.15,h*.026,d*.44,body);
   }
   prism(0,h*.77,0,w*.12,d*.12,h*.10,cream,10);
  }else if(r(/fountain|firepit/)){
   for(let i=0;i<(r(/fountain/)?3:1);i++){
    const s=1-.25*i,y=h*(i*.27+.03);
    prism(0,y,0,w*.49*s,d*.48*s,h*.18,body,12,.89);
    prism(0,y+h*.18,0,w*.38*s,d*.37*s,.014,r(/fountain/)?glass:'#d8704c',10);
   }
  }else{
   foot(h*.40);
   box(0,h*.55,0,w,h*.12,d*.65);
   for(const side of [-1,1])box(0,h*.20,side*d*.39,w*.95,h*.10,d*.20,accent);
   if(r(/swing/)){
    for(const side of [-1,1])for(const z of [-d*.39,d*.39])line([side*w*.43,0,z],[side*w*.43,h*.92,0],.031,body);
    box(0,h*.91,0,w,h*.07,d*.084);
   }
  }
 }else if(r(/desk|^table$|side|coffee|dining|bistro|breakfast|folding|nesting|pedestal/)){
  table(h,form);
  if(r(/desk/))box(w*.24,h*.65,0,w*.42,h*.23,d*.84,accent);
  if(r(/nesting/))box(w*.29,h*.51,d*.12,w*.54,h*.12,d*.45,accent);
 }else{
  // Cabinet, shelf, island, router, clothing rail and other upright
  // organizers. Taller building samples get a more architectonic rhythm.
  const open=r(/shel|locker|rack|vitrine|wardrobe|towel/);
  const feet=Math.min(.09,h*.13);
  if(open){
   box(-w*.45,0,0,w*.085,h,d);
   box(w*.45,0,0,w*.085,h,d);
   box(0,0,-d*.43,w,h,d*.08,shade(body,-.14));
   for(let i=0;i<=4;i++)box(0,h*i*.23,w*.005,w*.99,h*.043,d,body);
   for(let i=0;i<3;i++)box(w*(i-.94)*.16,h*.27,0,w*.092,h*.17,d*.46,i%2?accent:cream);
  }else{
   foot(feet);
   box(0,feet,0,w,h-feet,d,body);
   box(0,h*.91,0,w*1.024,h*.09,d*1.024,accent);
   const rows=r(/safe|counter|island|hamper/)?2:3;
   for(let i=0;i<rows;i++){
    const y=feet+(h-feet)*(i+.55)/rows,z=d*.509;
    line([-w*.42,y+h*.12,z],[w*.42,y+h*.12,z],.013,shade(body,-.34),.42);
    line([-w*.122,y,z+.019],[w*.122,y,z+.019],.025,silver,.45);
   }
  }
 }

 // Fit the projected shape, not the physical bounding rectangle. Thin
 // samples remain readable without artificially inflating their thickness.
 const all=facets.flatMap(f=>f.points.map(screen));
 const minX=Math.min(...all.map(p=>p[0])),maxX=Math.max(...all.map(p=>p[0]));
 const minY=Math.min(...all.map(p=>p[1])),maxY=Math.max(...all.map(p=>p[1]));
 const s=Math.min(67/Math.max(.03,maxX-minX),48/Math.max(.03,maxY-minY));
 const tx=48-(minX+maxX)*s/2,ty=30-(minY+maxY)*s/2;
 const n=v=>Math.round(v*10)/10;
 const shadowX=Math.min(35,Math.max(12,(maxX-minX)*s*.47));
 const shadowY=Math.min(61,maxY*s+ty+1);
 const art=facets.sort((a,b)=>a.z-b.z).map(f=>{
  const points=f.points.map(p=>{const [x,y]=screen(p);return n(x*s+tx)+' '+n(y*s+ty);}).join('L');
  if(f.width)return '<path d="M'+points+'" stroke="'+f.color+'" stroke-width="'+n(Math.max(.7,f.width*s))+'" stroke-linecap="round" fill="none"/>';
  // Tiny common join stroke closes raster seams between exact coplanar faces.
  return '<path d="M'+points+'Z" fill="'+f.color+'" stroke="'+f.color+'" stroke-width=".24" stroke-linejoin="round"/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64"><defs><radialGradient id="s"><stop stop-color="#0a101a" stop-opacity=".58"/><stop offset="1" stop-color="#0a101a" stop-opacity="0"/></radialGradient></defs><ellipse cx="48" cy="'+n(shadowY)+'" rx="'+n(shadowX)+'" ry="5" fill="url(#s)"/>'+art+'</svg>';
}

export function furnitureThumbnailUrl(item={},swatch='original'){
 // Accept authored ID, finish object or literal safe hex. Do not interpolate
 // labels/URLs; numbers and hex are the entire untrusted-data SVG surface.
 const selected=typeof swatch==='object'&&swatch!==null?swatch:
  furnitureFinish(item,typeof swatch==='string'?swatch:'original');
 const color=hex(swatch)||hex(selected?.color)||hex(item.color)||'#638194';
 const roughness=coefficient(selected?.roughness,.68);
 const metalness=coefficient(selected?.metalness,.07);
 const w=metric(item.w,.70),d=metric(item.d,.53),h=metric(item.h,.93);
 const form=formFor(item);
 const key=JSON.stringify([form,item.placement==='floor-cover',Number(item.seatY)||0,w,d,h,color,roughness,metalness]);
 const current=thumbs.get(key);
 if(current){thumbs.delete(key);thumbs.set(key,current);return current;}
 const svg=isometric(item,{color,roughness,metalness},w,d,h,form);
 const url='data:image/svg+xml,'+encodeURIComponent(svg);
 if(thumbs.size>=FURNITURE_THUMB_CACHE_LIMIT)thumbs.delete(thumbs.keys().next().value);
 thumbs.set(key,url);
 return url;
}

/** Diagnostics for performance assertions; no catalog data is cached here. */
export const furnitureThumbnailCacheSize=()=>thumbs.size;
