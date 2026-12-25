/** Game Studio panel. This is an offline map review, not a GPS service.
 * Mount from the existing workspace app; no new global shell or storage. */
import { MAP_SOURCES, buildChesterMapReview } from './tgg-maps-model.js';

const NS='http://www.w3.org/2000/svg';
const svgNode=(doc,tag,attrs)=>{const el=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
const points=(list)=>list.map(p=>p.map(n=>Number(n.toFixed(2))).join(',')).join(' ');
const terrainColors=['#1c3733','#23413b','#31483e','#415345','#555e4b','#696a53','#7d765d','#908568'];
function drawSource(doc,map,review,flags,query) {
 const {terrain}=review;
 if(flags.terrain){
  const buckets=Array.from({length:8},()=>[]);
  const step=2,cell=terrain.mPerCell,half=cell*(terrain.size-1)/2;
  for(let z=0;z<terrain.size;z+=step)for(let x=0;x<terrain.size;x+=step){
   const height=terrain.grid[z*terrain.size+x],idx=Math.max(0,Math.min(7,Math.floor(8*(height-terrain.min)/Math.max(.01,terrain.max-terrain.min))));
   const px=x*cell-half,pz=z*cell-half,w=Math.min(step,terrain.size-x)*cell;
   buckets[idx].push('M'+px.toFixed(2)+' '+pz.toFixed(2)+'h'+w.toFixed(2)+'v'+w.toFixed(2)+'h-'+w.toFixed(2)+'Z');
  }
  buckets.forEach((b,i)=>map.append(svgNode(doc,'path',{d:b.join(' '),fill:terrainColors[i],'data-map-layer':'terrain'})));
 }
 if(flags.buildings)for(const b of review.buildings){
  const ring=[];for(let i=0;i<b.ring.length;i+=2)ring.push([b.ring[i],b.ring[i+1]]);
  map.append(svgNode(doc,'polygon',{points:points(ring),fill:'#d9c4a1',stroke:'#554b40','stroke-width':.7,'data-map-layer':'building'}));
 }
 if(flags.roads)for(const r of review.roads){
  const match=query&&r.name.toLowerCase().includes(query);
  map.append(svgNode(doc,'polyline',{points:points(r.points),fill:'none',stroke:match?'#ffe081':'#c1d4e4',
   'stroke-width':match?7:r.kind.includes('primary')?3.5:2,'stroke-linejoin':'round','data-map-layer':'road','data-match':match?'yes':'no'}));
 }
 if(flags.rails)for(const r of review.railLines)
  map.append(svgNode(doc,'polyline',{points:points(r.points),fill:'none',stroke:'#ff9c66','stroke-width':3.2,'stroke-dasharray':'9 5','data-map-layer':'rail'}));
}
function drawAlignment(doc,map,review){
 for(const r of review.alignment){
  const observed=!!r.sourceWay;
  map.append(svgNode(doc,'line',{x1:r.from.x,y1:r.from.z,x2:r.to.x,y2:r.to.z,stroke:observed?'#7fddd2':'#ffb66e',
   'stroke-width':observed?2:3,'stroke-dasharray':observed?'none':'5 3','data-map-layer':observed?'aligned-road':'authored-seam'}));
 }
}
const element=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
export function mountTGGMapsDesk(root=document){
 if(root.getElementById('tgg-maps-desk'))return null;
 const workspaces=root.querySelector('[aria-labelledby="production-workspaces"]');
 if(!workspaces)return null;
 const desk=element(root,'section');desk.id='tgg-maps-desk';desk.className='panel';desk.setAttribute('aria-labelledby','tgg-maps-title');
 const eyebrow=element(root,'span','TGG GAME STUDIO · ORIGINAL MAP REVIEW');eyebrow.className='eyebrow';
 const heading=element(root,'h2','TGG Maps · Chester');heading.id='tgg-maps-title';
 const description=element(root,'p','Inspect real public roads, building footprints, rail centerlines and terrain. Compare the mapped downtown with the existing compressed TGG World roadway. Review only; no changes to the playable map.');
 const status=element(root,'p','Loading the pinned Chester geography…');status.setAttribute('role','status');status.className='note';
 const controls=element(root,'div');controls.className='actions';controls.style.flexWrap='wrap';
 const mode=element(root,'select');mode.setAttribute('aria-label','Map review view');
 for(const [value,label] of [['source','Real Chester source map'],['game','Current TGG downtown alignment']]){const o=element(root,'option',label);o.value=value;mode.append(o);}
 controls.append(mode);
 const flags={roads:true,buildings:true,terrain:true,rails:true};const toggles=[];
 for(const key of Object.keys(flags)){
  const label=element(root,'label');const box=element(root,'input');box.type='checkbox';box.checked=true;box.setAttribute('aria-label','Show '+key);
  label.append(box,element(root,'span',key[0].toUpperCase()+key.slice(1)));controls.append(label);toggles.push(box);
  box.addEventListener('change',()=>{flags[key]=box.checked;render();});
 }
 const search=element(root,'input');search.type='search';search.placeholder='Street name (e.g. Main Street)';search.maxLength=60;search.setAttribute('aria-label','Highlight street name');controls.append(search);
 let zoom=1,x=0,z=0,review=null,disposed=false;
 for(const [label,handler] of [['−',()=>zoom=Math.max(.75,zoom/1.4)],['+',()=>zoom=Math.min(6,zoom*1.4)],['←',()=>x-=1],['→',()=>x+=1],['↑',()=>z-=1],['↓',()=>z+=1],['Reset view',()=>{zoom=1;x=0;z=0;}]]){const button=element(root,'button',label);button.type='button';button.className='button secondary';button.addEventListener('click',()=>{handler();render();});controls.append(button);}
 const map=svgNode(root,'svg',{role:'img','aria-label':'TGG Chester map review',viewBox:'-1050 -1200 2100 2400',preserveAspectRatio:'xMidYMid meet'});
 map.style.width='100%';map.style.height='min(58vh,560px)';map.style.minHeight='280px';map.style.background='#142121';map.style.border='1px solid #50605b';map.style.borderRadius='8px';
 const legend=element(root,'p','Roads: pale blue · buildings: tan · elevation: shaded green · rail: orange dash.');legend.className='note';
 const counts=element(root,'p','');counts.setAttribute('aria-live','polite');
 const attribution=element(root,'p','');attribution.className='note';
 attribution.append('© OpenStreetMap contributors · ODbL-1.0. Terrain: Mapzen/AWS; 3DEP, SRTM & GMTED data courtesy of the U.S. Geological Survey (provider origin attribution). Rail: U.S. Census Bureau. Source snapshots, not navigation or property boundaries.');
 const links=element(root,'ul');for(const source of MAP_SOURCES){const item=element(root,'li');const link=element(root,'a',source.label);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';item.append(link,' — '+source.status+' · '+source.license);links.append(item);}
 const rawLink=element(root,'a','Download existing ODbL geographic source snapshot');rawLink.href='../geo/chester.json';rawLink.download='chester-osm-2026-12-07.json';
 const railLink=element(root,'a','Download separate Census rail snapshot');railLink.href='../geo/chester-rail-census-2026.json';railLink.download='chester-rail-census-2026.json';
 const access=element(root,'div');access.className='actions';access.append(rawLink,railLink);
 desk.append(eyebrow,heading,description,status,controls,map,legend,counts,attribution,access,links);workspaces.after(desk);
 function render(){
  if(!review||disposed)return;
  const game=mode.value==='game',b=review.downtownBounds,base=game?Math.max(b.maxX-b.minX,b.maxZ-b.minZ)+30:2400;
  const size=base/zoom,cx=game?(b.maxX+b.minX)/2:0,cz=game?(b.maxZ+b.minZ)/2:0;
  map.setAttribute('viewBox',[cx-size/2+x*size*.15,cz-size/2+z*size*.15,size,size].join(' '));
  map.replaceChildren();for(const t of toggles)t.disabled=game;search.disabled=game;
  if(game){drawAlignment(root,map,review);legend.textContent='Mapped source street segments: teal. Existing authored game connector: dashed orange. Compression is not a surveyed 1:1 transform.';}
  else{drawSource(root,map,review,flags,search.value.trim().toLowerCase());legend.textContent='Roads: pale blue · buildings: tan · elevation: shaded green · rail: orange dash.';}
  const c=review.counts;
  counts.textContent=game?c.downtownWays+' source ways · '+c.downtownSegments+' mapped segments · '+c.gameSeams+' authored connector.':
   c.roads+' roads · '+c.buildings+' footprints ('+c.estimatedOrUnknownHeights+' heights unknown or estimated) · '+c.terrainSamples+' terrain samples · '+c.railFeatures+' rail features. '+(search.value.trim()?review.roads.filter(r=>r.name.toLowerCase().includes(search.value.trim().toLowerCase())).length+' matching street ways.':'');
 }
 mode.addEventListener('change',()=>{zoom=1;x=0;z=0;render();});search.addEventListener('input',render);
 const ready=Promise.all(['../geo/chester.json','../geo/chester-rail-census-2026.json'].map(async path=>{
  const url=new URL(path,root.baseURI);
  if(url.origin!==new URL(root.baseURI).origin)throw new Error('External map fetch blocked.');
  const response=await fetch(url,{credentials:'same-origin'});if(!response.ok)throw new Error('Local geometry missing.');return response.json();
 })).then(([data,rail])=>{review=buildChesterMapReview(data,rail);status.textContent='Loaded verified repository snapshots · OSM 2026-12-07; Census rail 2026-01-01. No live tracking.';render();return review;})
 .catch(error=>{status.textContent='Map review unavailable: '+error.message;return null;});
 return {root:desk,ready,dispose(){disposed=true;desk.remove();}};
}
