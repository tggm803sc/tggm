/** TGG Maps: review-only source and alignment model. Never alters scene,
 * collision, save, road graph or player location. All coordinates are public
 * city geometry, not geocoding or a GPS lookup. */
import { validateGeoDataset } from '../../src/world/geo/dataset.js';
import { CHESTER_DOWNTOWN_WAYS } from '../../src/world/geo/chester-downtown-source.js';
import { planChesterDowntown, projectChesterDowntown, CHESTER_DOWNTOWN_BOUNDS } from '../../src/world/geo/chester-downtown.js';

const fixed=(x)=>Object.freeze(x);
export const MAP_SOURCES=fixed([
 fixed({id:'osm',label:'OpenStreetMap contributors',status:'shipped snapshot',license:'ODbL-1.0',
  url:'https://www.openstreetmap.org/copyright',data:'geo/chester.json',layers:'Roads and anonymous building footprints; derived database remains available under ODbL.'}),
 fixed({id:'terrain',label:'Mapzen/AWS Terrain Tiles; USGS terrain attribution',status:'shipped snapshot',license:'Per-provider source terms',
  url:'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',data:'geo/chester.json',layers:'Terrain grid; source metadata does not identify individual DEM tiles or survey accuracy.'}),
 fixed({id:'rail',label:'U.S. Census Bureau TIGERweb Railroads',status:'verified clipped public snapshot',license:'US Government public domain',
  url:'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/9',data:'geo/chester-rail-census-2026.json',layers:'Rail centerlines, not signals, crossings, track operation or playable train routes.'}),
 fixed({id:'tiger-roads',label:'U.S. Census TIGER/Line road layers',status:'reference only; not imported',license:'US Government public domain',
  url:'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html',layers:'Separate potential road cross-check, no OSM conflation.'}),
 fixed({id:'3dep',label:'USGS 3DEP',status:'reference only; not imported',license:'US Government public domain',
  url:'https://www.usgs.gov/3d-elevation-program/about-3dep-products-services',layers:'Potential higher-resolution DEM; individual tile coverage and datum need validation.'}),
]);
export const CHESTER_ORIGIN=fixed([-81.2143,34.7049]);
export const CHESTER_BBOX=fixed([-81.2248,34.6944,-81.2038,34.7154]);
const finite=(v)=>typeof v==='number'&&Number.isFinite(v);
const bounded=v=>finite(v)&&Math.abs(v)<=100000;
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(bounded);
const unique=list=>new Set(list.map(x=>x.id)).size===list.length;
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>a[i]===v);
const invalid=(reason)=>{throw new Error(reason);};
export function geoToLocal([lon,lat]){
 if(![lon,lat].every(finite))invalid('Invalid WGS84 coordinate');
 const [x0,y0]=CHESTER_ORIGIN;
 return [(lon-x0)*111320*Math.cos(y0*Math.PI/180),-(lat-y0)*110574];
}
export function validateChesterSnapshot(data){
 validateGeoDataset(data);
 if(data.slug!=='chester'||!same(data.origin,CHESTER_ORIGIN)||
    data.provenance.license!=='ODbL-1.0'||data.provenance.attribution!=='© OpenStreetMap contributors'||
    data.provenance.version!=='2026-12-07'||!data.provenance.source?.includes('OpenStreetMap')||
    !data.provenance.terrain?.includes('AWS elevation-tiles-prod')||
    data.provenance.bbox!=='34.69440,-81.22480,34.71540,-81.20380')
  invalid('Expected the pinned Chester OSM snapshot and attribution.');
 const {roads,buildings,terrain}=data;
 if(roads.length>1000||buildings.length>1000||!unique(roads)||!unique(buildings)||
    !roads.every(r=>r&&/^w\d+$/.test(r.id)&&Array.isArray(r.points)&&r.points.length>=2&&r.points.length<=1000&&r.points.every(pair)&&typeof r.name==='string')||
    !buildings.every(b=>b&&/^w\d+$/.test(b.id)&&Array.isArray(b.ring)&&b.ring.length>=6&&b.ring.length<=2000&&b.ring.length%2===0&&b.ring.every(bounded)&&finite(b.height)&&b.height>=0))
  invalid('Invalid or excessive Chester features.');
 if(!Number.isInteger(terrain.size)||terrain.size>128||!finite(terrain.mPerCell)||terrain.mPerCell<=0||
    !terrain.grid.every(v=>finite(v)&&v>=0&&v<=1000)||
    !finite(terrain.min)||!finite(terrain.max)||terrain.min>terrain.max)
  invalid('Invalid terrain values.');
 return data;
}
export function validateRailSnapshot(rail){
 if(!rail||rail.schema!=='tgg.maps.rail-review.v1'||rail.license!=='US Government public domain'||
    !rail.source?.includes('U.S. Census Bureau')||rail.vintage!=='2026-01-01'||
    !same(rail.bbox,CHESTER_BBOX)||!/^[a-f0-9]{64}$/.test(rail.rawSha256)||
    !rail.sourceUrl?.startsWith('https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/9/query?')||
    !Array.isArray(rail.features)||rail.features.length>50||!unique(rail.features))
  invalid('Rail source receipt is invalid.');
 const [west,south,east,north]=rail.bbox;
 if(!rail.features.every(f=>f&&/^\d+:\d+$/.test(f.id)&&f.mtfcc==='R1011'&&Array.isArray(f.points)&&f.points.length>=2&&f.points.length<=1000&&
    f.points.every(p=>pair(p)&&p[0]>=west&&p[0]<=east&&p[1]>=south&&p[1]<=north)))
  invalid('Rail feature lies outside the reviewed Chester box.');
 return rail;
}
const pathEq=(a,b)=>same(a,b);
const containsContiguous=(full,excerpt)=>full.some((_,i)=>excerpt.every((p,j)=>pathEq(full[i+j],p)));
export function buildChesterMapReview(raw,rawRail){
 const data=validateChesterSnapshot(raw),rail=validateRailSnapshot(rawRail);
 const known=new Map(data.roads.map(r=>[r.id,r]));
 for(const way of CHESTER_DOWNTOWN_WAYS)if(!known.has(way.id)||!containsContiguous(known.get(way.id).points,way.points))
  invalid('Current game excerpt no longer matches the shipped road source: '+way.id);
 const roads=data.roads.map(r=>({id:r.id,name:r.name,kind:r.kind,points:r.points.map(p=>[...p])}));
 const buildings=data.buildings.map(b=>({id:b.id,ring:[...b.ring],height:b.height>0&&!b.estimated?b.height:null}));
 const railLines=rail.features.map(r=>({id:r.id,points:r.points.map(geoToLocal)}));
 const alignment=planChesterDowntown().map(s=>({from:{...s.from},to:{...s.to},sourceWay:s.sourceWay,width:s.width,kind:s.sourceWay?'mapped-source':'authored-game-seam'}));
 return {mode:'review-only',origin:[...CHESTER_ORIGIN],bbox:[...CHESTER_BBOX],
  provenance:{osmVersion:data.provenance.version,railVintage:rail.vintage,railRawSha256:rail.rawSha256,terrain:data.provenance.terrain},
  counts:{roads:roads.length,buildings:buildings.length,estimatedOrUnknownHeights:buildings.filter(b=>b.height===null).length,
   terrainSamples:data.terrain.grid.length,railFeatures:railLines.length,downtownWays:CHESTER_DOWNTOWN_WAYS.length,
   downtownSegments:alignment.filter(s=>s.sourceWay).length,gameSeams:alignment.filter(s=>!s.sourceWay).length},
  terrain:{size:data.terrain.size,mPerCell:data.terrain.mPerCell,min:data.terrain.min,max:data.terrain.max,grid:[...data.terrain.grid]},
  roads,buildings,railLines,alignment,
  downtownBounds:{...CHESTER_DOWNTOWN_BOUNDS},
  downtownAnchor:projectChesterDowntown([179.5,221.5]),
  roomOrRoadCommit:false,collisionCommit:false};
}
