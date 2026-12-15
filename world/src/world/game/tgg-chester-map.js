// Original TGG block in local metres. Origin [0,0] only packages it for the GeoJSON importer.
const degree = 180 / (Math.PI * 6378137);
const styles = Object.freeze({ shop:[23,18,7], home:[18,16,8], studio:[32,23,10] });
export const TGG_LOTS = Object.freeze([
  Object.freeze({id:'northwest',label:'Northwest lot',x:72,z:77}),
  Object.freeze({id:'northeast',label:'Northeast lot',x:182,z:77}),
  Object.freeze({id:'southwest',label:'Southwest lot',x:72,z:182}),
  Object.freeze({id:'southeast',label:'Southeast lot',x:182,z:182}),
]);
export const TGG_BUILDINGS = Object.freeze([
  Object.freeze({id:'shop',label:'Corner shop'}),
  Object.freeze({id:'home',label:'Row home'}),
  Object.freeze({id:'studio',label:'Music studio'}),
]);
const point = (x,z) => [x * degree, -z * degree];

export function buildChesterPackage(placements = new Map()) {
  const features = [
    {id:'chester-ave',type:'Feature',properties:{name:'Chester Avenue',highway:'residential',lanes:2},geometry:{type:'LineString',coordinates:[point(8,128),point(248,128)]}},
    {id:'studio-st',type:'Feature',properties:{name:'Studio Street',highway:'residential',lanes:2},geometry:{type:'LineString',coordinates:[point(128,8),point(128,248)]}},
  ];
  for (const {id,x,z} of TGG_LOTS) {
    const kind = placements.get(id);
    if (!TGG_BUILDINGS.some(b=>b.id===kind)) continue;
    const [w,d,height]=styles[kind], a=x-w/2, b=z-d/2;
    features.push({id,type:'Feature',properties:{building:kind,height},geometry:{type:'Polygon',
      coordinates:[[point(a,b),point(a+w,b),point(a+w,b+d),point(a,b+d),point(a,b)]]}});
  }
  return {origin:[0,0],source:'TGG original fictional Chester block',license:'Original TGG project content',version:'chester-1',
    collection:{type:'FeatureCollection',features}};
}
