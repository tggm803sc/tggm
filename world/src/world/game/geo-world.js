// Independent geographic import foundation. Inputs must be licensed for game use.
const R=6378137,rad=Math.PI/180;
export function localProjection(lon,lat){
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>=89)throw new RangeError('Invalid origin');
 return ([x,y])=>{if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90)throw new RangeError('Invalid coordinate');return [(x-lon)*rad*R*Math.cos(lat*rad),-(y-lat)*rad*R];};
}
export function importGeoWorld(collection,{origin,source,license,version}){
 if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features)||!source||!license||!version)throw Error('GeoJSON and provenance required');
 const project=localProjection(...origin),roads=[],buildings=[],rejected=[];
 for(const [index,f] of collection.features.entries()){
 try{
 const p=f.properties||{},g=f.geometry,id=String(f.id??index);
 if(g?.type==='LineString'&&p.highway){
 const points=g.coordinates.map(project);if(points.length<2)throw Error('Short road');
 const lanes=Number(p.lanes);roads.push({id,points,kind:p.highway,name:p.name||'',lanes:Number.isInteger(lanes)&&lanes>0&&lanes<=20?lanes:2,oneway:p.oneway==='yes'||p.oneway===true||p.oneway==='-1',reverse:p.oneway==='-1'});
 }else if(g?.type==='Polygon'&&p.building){
 const rings=g.coordinates.map(r=>r.map(project));if(!rings.length||rings.some(r=>r.length<4||r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1]))throw Error('Invalid building ring');
 const h=Number(p.height),levels=Number(p['building:levels']);buildings.push({id,rings,height:Number.isFinite(h)&&h>0?h:Number.isFinite(levels)&&levels>0?levels*3.2:6.4,heightEstimated:!(Number.isFinite(h)&&h>0)});
 }else rejected.push({index,reason:'Unsupported feature'});
 }catch(e){rejected.push({index,reason:e.message});}
 }
 return {schema:1,origin:[...origin],provenance:{source,license,version},roads,buildings,rejected};
}
