import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createCatalogSearch } from '../src/world/life/tgg-catalog-search.js';

const record=(id,label,meta={})=>Object.freeze({id,label,...meta});

test('stable ID, natural overlapping terms, accent normalization and prefix search rank relevant cards',()=>{
  const sofa=record('sofa-chester','Chester modular sofá',{category:'Living Room',theme:'chester-classic'});
  const panel=record('mixer-distillation','Compact studio mixing console',{category:'Studio 808',searchTags:['booth']});
  const lamp=record('lamp-vintage','Arc lamp with linen shade',{category:'Lighting',theme:'vintage-vinyl'});
  const modern=record('lamp-compact','Arc lamp',{category:'Lighting',theme:'studio-808-pro'});
  const index=createCatalogSearch(Object.freeze([lamp,panel,modern,sofa]));
  assert.equal(index.get('lamp-vintage'),lamp);
  assert.equal(index.get('not-on-sale'),null);
  assert.deepEqual(index.search({query:' arc LAMP '}).items,[modern,lamp]);
  assert.deepEqual(index.search({query:'mix COMPACT'}).items,[panel]);
  assert.deepEqual(index.search({query:'cheS MODU sofa'}).items,[sofa]);
  assert.deepEqual(index.search({query:'chester couch'}).items,[sofa],'useful related words without loosening facets');
  assert.deepEqual(index.search({query:'lamp-vintage'}).items,[lamp]);
  assert.deepEqual(index.search({query:'Arc',category:'light'}).items,[],'facet is exact, not a text prefix');
  assert.deepEqual(index.search({query:'not-a-real-armoire'}).items,[]);
});

test('category, theme and signature-color filters intersect exactly, with readable aliases',()=>{
  const green=record('sage-lamp','Erin floor light',{category:'Lighting',theme:'chester-classic',
    themeName:'Chester Classic',colorId:'sage-green',colorName:'Sage Green',color:0xaabbcc});
  const blue=record('midnight-lamp','Navy lamp',{category:'Lighting',theme:'studio-808-pro',
    themeName:'Studio 808 Pro',colorId:'midnight-blue',colorName:'Midnight Blue',color:0x132839});
  const rug=record('midnight-rug','Midnight performance rug',{category:'Living Room',theme:'studio-808-pro',
    colorId:'midnight-blue',colorName:'Midnight Blue'});
  const old=record('legacy-table','Legacy side table',{category:'Tables',collection:'night',color:0xaabbcc});
  const index=createCatalogSearch([green,blue,rug,old]);
  assert.deepEqual(index.search({category:'lighting',theme:'Studio 808 Pro',color:'MIDNIGHT BLUE'}).items,[blue]);
  assert.deepEqual(index.search({category:'lighting',theme:'chester-classic',color:'midnight-blue'}).items,[]);
  assert.deepEqual(index.search({theme:'studio'}).items,[],'collection exact');
  assert.deepEqual(index.search({color:'midnight'}).items,[],'signature finish exact');
  assert.deepEqual(index.search({theme:'night'}).items,[old]);
  assert.deepEqual(index.search({color:'#abc'}).items,[green,old]);
  assert.deepEqual(index.search({query:'sage',group:'Lighting'}).items,[green]);
  assert.deepEqual(index.search({group:'Surfaces'}).items,[old]);
  assert.deepEqual(index.themes[0],{id:'chester-classic',label:'Chester Classic'});
  assert.ok(index.colors.some(c=>c.id==='midnight-blue'&&c.label==='Midnight Blue'));
  assert.ok(Object.isFrozen(index.colors)&&Object.isFrozen(index.themes[0]));
});

const productSize=125,themes=8,signatures=5;
const bulk=Object.freeze(Array.from({length:productSize},(_,archetype)=>Array.from({length:themes},(_,theme)=>
  Array.from({length:signatures},(_,color)=>Object.freeze({
    id:'tgg-pro-furniture-'+archetype+'-theme-'+theme+'-color-'+color,
    label:'Theme '+theme+' furniture family '+archetype+' signature '+color,
    category:['Studio 808','Living Room','Bedroom & Wardrobe','Kitchen & Dining','Bathroom & Wellness',
      'Gaming & Flex Props','Lighting','Decor & Plants','Outdoor & Yard','Walls/Floors/Doors/Windows'][archetype%10],
    theme:'theme-'+theme,themeName:'Build theme '+theme,colorId:'color-'+color,colorName:'Signature '+color,
    get createModel(){throw new Error('search must not load model geometry');},
    get icon(){throw new Error('search must not request card icons');},
  })))).flat(2));

test('5,000 metadata records return just 8 or 24 visible cards; out-of-range and no-match pages are stable',()=>{
  const index=createCatalogSearch(bulk);
  assert.equal(createCatalogSearch(bulk),index,'unchanged list does not rebuild metadata');
  const first=index.search(),next=index.search({page:1});
  assert.deepEqual([first.total,first.items.length,first.page,first.pages],[5000,8,0,625]);
  assert.deepEqual(first.items,bulk.slice(0,8));
  assert.deepEqual(next.items,bulk.slice(8,16));
  assert.deepEqual(index.search({pageSize:24,page:3}).items,bulk.slice(72,96));
  assert.deepEqual(index.search({pageSize:10000,page:1}).items,bulk.slice(8,16),'enforce UI bound');
  const last=index.search({pageSize:24,page:100000});
  assert.deepEqual([last.total,last.items.length,last.page,last.pages],[5000,8,208,209]);
  assert.deepEqual(index.search({theme:'unknown',page:100}),{items:[],total:0,page:0,pages:1,pageSize:8});
  assert.equal(index.get(bulk[3123].id),bulk[3123]);
  assert.equal(index.search({query:bulk[3123].id}).items[0],bulk[3123]);
  assert.ok(Object.isFrozen(next.items));
});

test('broad, paged and selective searches are bounded and warm queries stay cheap on 5,000 metadata records',()=>{
  const index=createCatalogSearch(bulk);
  const start=performance.now();
  for(let i=0;i<180;i++){
    const page=index.search(i%3===0
      ? {query:'theme furniture',page:i%125,pageSize:i%2===0?24:8}
      : {query:'family',theme:'theme-'+i%8,color:'color-'+i%5,page:i%7,pageSize:24});
    assert.ok(page.items.length<=page.pageSize);
    if(i%3)assert.equal(page.total,125);
  }
  // Coarse ceiling for asymptotic regressions, not a target device FPS claim.
  assert.ok(performance.now()-start<3500,'paging must not repeatedly rescan all catalog labels');
});

test('duplicate malformed data cannot create duplicate IDs or surprise page bounds',()=>{
  const a=record('a','First'),repeat=record('a','Repeated');
  const index=createCatalogSearch([null,undefined,{},a,repeat,record('','Empty')]);
  assert.equal(index.get('a'),a);
  assert.deepEqual(index.search({query:0,page:NaN}),{items:[a],total:1,page:0,pages:1,pageSize:8});
});
