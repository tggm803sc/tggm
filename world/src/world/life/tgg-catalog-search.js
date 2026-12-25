import { catalogMetadata } from './tgg-build-buy-meta.js';
/**
 * Small read-only metadata index for Build / Buy. Model construction belongs
 * to the caller after selection. Pagination returns only the current cards.
 */
export const CATALOG_PAGE_SIZES=Object.freeze([8,24]);
const MAX_QUERY_LENGTH=120,MAX_QUERY_TOKENS=12,MAX_MEMO=32;
const instances=new WeakMap();
const empty=Object.freeze([]);
const WORDS=/[\p{L}\p{N}]+/gu;
const MARKS=/\p{M}/gu;
const ALIASES=Object.freeze({
 couch:['sofa','sectional'],
 couches:['sofa','sectional'],
 loveseat:['love','sofa'],
 television:['tv'],
 fridge:['refrigerator'],
 refrigerator:['fridge'],
 carpet:['rug'],
});

function folded(v){
  return typeof v==='string'?v.normalize('NFKD').replace(MARKS,'').toLowerCase().trim():'';
}
function words(v){return folded(v).match(WORDS)||empty;}
function phrase(v){return words(v).join(' ');}
function list(value){return Array.isArray(value)?value:value==null?empty:[value];}
function colorKey(value){
  if(typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=0xffffff)
    return '#'+value.toString(16).padStart(6,'0');
  if(typeof value!=='string')return '';
  const s=folded(value);
  if(/^0x[\da-f]{6}$/.test(s))return '#'+s.slice(2);
  if(/^#[\da-f]{3}$/.test(s))return '#'+[...s.slice(1)].map(v=>v+v).join('');
  if(/^#[\da-f]{6}$/.test(s))return s;
  return phrase(s);
}
function facetDisplay(v){
  if(v==null)return null;
  if(typeof v==='string')return {id:v,label:v};
  if(typeof v==='number'){
    const key=colorKey(v);return key?{id:key,label:key.toUpperCase()}:null;
  }
  if(typeof v==='object'){
    const id=v.id??v.key??v.name??v.label??v.hex;
    if(typeof id==='string')return {id,label:v.label??v.name??id};
  }
  return null;
}
function readTheme(item){
  const a=item.theme??item.themeId??item.collection;
  const primary=facetDisplay(a);
  const themes=[primary,...list(item.themeIds).map(facetDisplay),...list(item.themes).map(facetDisplay)].filter(Boolean);
  const label=item.themeLabel??item.themeName;
  if(primary && typeof label==='string')primary.label=label;
  return {facets:themes,aliases:[item.themeId,item.themeLabel,item.themeName,item.collection]};
}
function readColor(item){
  const primary=facetDisplay(item.colorId??item.colorwayId??item.variantColor??item.colorway
    ??item.colorName??item.colorLabel??item.variant?.colorId??item.variant?.color??item.color??item.swatch);
  const colors=[primary,...list(item.colorIds).map(facetDisplay),...list(item.variantColors).map(facetDisplay)].filter(Boolean);
  if(primary){
    const label=item.colorLabel??item.colorName??item.variant?.colorName??item.variant?.label;
    if(typeof label==='string'&&label.trim())primary.label=label;
  }
  return {facets:colors,aliases:[item.colorId,item.colorwayId,item.colorName,item.colorLabel,
    facetDisplay(item.variantColor)?.id,facetDisplay(item.colorway)?.id,item.color,item.variant?.color]};
}
function groupFor(item){
  if(typeof item.dockCategory==='string'&&item.dockCategory.trim())return item.dockCategory;
  const c=phrase(item.category);
  if(item.seatY!==undefined || /^(comfort|seating|bedroom)$/.test(c))return 'Comfort';
  if(/electronic|studio gear/.test(c)||item.theme==='studio')return 'Electronics & Studio 808';
  if(/appliance|plumbing/.test(c))return 'Appliances';
  if(/decor|light|plant/.test(c))return 'Decor & Plants';
  if(/\bwalls?\b|\bfloors?\b/.test(c))return 'Walls & Floors';
  if(/table|surface|workspace|storage/.test(c)||item.id==='side-table')return 'Surfaces';
  return item.category??'';
}
function facetIndex(norm=phrase){
  const postings=new Map(),descriptors=new Map();
  return {
    create(index,values,aliases=empty){
      const keys=new Set();
      for(const facet of values){
        const key=norm(facet.id);
        if(!key)continue;
        keys.add(key);
        const label=typeof facet.label==='string'&&facet.label.trim()?facet.label:facet.id;
        if(!descriptors.has(key))descriptors.set(key,Object.freeze({id:facet.id,label}));
        if(norm(label))keys.add(norm(label));
      }
      for(const alias of aliases){
        const key=norm(alias);
        if(key)keys.add(key);
      }
      for(const key of keys){
        if(!postings.has(key))postings.set(key,[]);
        postings.get(key).push(index);
      }
    },
    get(key){return postings.get(key)||empty;},
    display(){return Object.freeze([...descriptors.values()]);},
  };
}
function pushWord(bucket,key,index){
  let values=bucket.get(key);
  if(!values){values=[];bucket.set(key,values);}
  values.push(index);
}
function lowerBound(array,key){
  let low=0, high=array.length;
  while(low<high){
    const mid=(low+high)>>>1;
    if(array[mid]<key)low=mid+1;
    else high=mid;
  }
  return low;
}
function union(input){
  if(input.length===0)return empty;
  if(input.length===1)return input[0];
  const found=new Set();
  for(const entries of input)for(const entry of entries)found.add(entry);
  return [...found].sort((a,b)=>a-b);
}
function intersect(a,b){
  const out=[];
  let i=0,j=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){out.push(a[i]);i++;j++;}
    else if(a[i]<b[j])i++;
    else j++;
  }
  return out;
}
function memo(map,key,compute){
  if(map.has(key)){
    const hit=map.get(key);map.delete(key);map.set(key,hit);return hit;
  }
  const value=compute();
  map.set(key,value);
  if(map.size>MAX_MEMO)map.delete(map.keys().next().value);
  return value;
}
function foundRank(row,query,keywords){
  if(query===row.id)return 0;
  if(query===row.label)return 1;
  if(row.label.startsWith(query))return 2;
  if(row.label.includes(' '+query))return 3;
  if(keywords.every(word=>row.titleWords.includes(word)))return 4;
  if(keywords.every(word=>row.titleWords.some(titleWord=>titleWord.startsWith(word))))return 5;
  if(keywords.every(word=>row.idWords.includes(word)))return 6;
  return 7;
}

/** Index once per available immutable list. Results contain no hidden pages. */
export function createCatalogSearch(items){
  if(!Array.isArray(items))throw new TypeError('Catalog must be an array');
  if(instances.has(items))return instances.get(items);
  const byId=new Map(),rows=[],postings=new Map();
  const categories=facetIndex(),groups=facetIndex(),themes=facetIndex(),colors=facetIndex(colorKey);
  const rooms=facetIndex(),functions=facetIndex(),buildTypes=facetIndex(),packs=facetIndex(),tiers=facetIndex(),primaryGroups=facetIndex();
  for(const item of items){
    if(!item||typeof item.id!=='string'||!item.id.trim()||byId.has(item.id))continue;
    const i=rows.length, label=item.label??item.name??item.id;
    const idWords=words(item.id), titleWords=words(label);
    const category=facetDisplay(item.category), group=facetDisplay(groupFor(item));
    const theme=readTheme(item),color=readColor(item);
    rows.push({item,label:titleWords.join(' '),id:idWords.join(' '),titleWords,idWords});
    byId.set(item.id,item);
    categories.create(i,category?[category]:group?[group]:empty);
    groups.create(i,group?[group]:empty,category?[category.id]:empty);
    themes.create(i,theme.facets,theme.aliases);
    colors.create(i,color.facets,color.aliases);
    const meta=catalogMetadata(item);
    rooms.create(i,meta.rooms);functions.create(i,meta.functions);buildTypes.create(i,[meta.buildType]);packs.create(i,meta.packs);tiers.create(i,[meta.tier]);primaryGroups.create(i,[meta.primaryGroup]);
    const key=new Set([...idWords,...titleWords]);
    for(const field of [item.name,item.archetypeLabel,item.shape,item.finish,item.placement,item.dockCategory,item.category,
      ...theme.facets.flatMap(v=>[v.id,v.label]),...theme.aliases,...color.facets.flatMap(v=>[v.id,v.label]),
      ...list(item.tags),...list(item.searchTags),...list(item.aliases),
      ...meta.rooms.flatMap(v=>[v.id,v.label]),...meta.functions.flatMap(v=>[v.id,v.label]),meta.buildType.id,meta.buildType.label,
      ...meta.packs.flatMap(v=>[v.id,v.label]),meta.tier.id,meta.primaryGroup.id,meta.primaryGroup.label,...meta.tags])
      for(const token of words(field))key.add(token);
    for(const token of key)pushWord(postings,token,i);
  }
  const all=rows.map((_,i)=>i),terms=[...postings.keys()].sort();
  const tokenCache=new Map(),resultCache=new Map();
  function tokenPostings(token){
    return memo(tokenCache,token,()=>{
      const arrays=[];
      let i=lowerBound(terms,token);
      while(i<terms.length&&terms[i].startsWith(token))arrays.push(postings.get(terms[i++]));
      for(const alias of ALIASES[token]||empty){
        const p=postings.get(alias);if(p)arrays.push(p);
      }
      return union(arrays);
    });
  }
  function search({query='',category='',theme='',color='',group='',room='',functionId='',buildType='',pack='',tier='',primaryGroup='',page=0,pageSize=8}={}){
    const limit=pageSize===24?24:8;
    const original=typeof query==='string'?query.slice(0,MAX_QUERY_LENGTH):'';
    const present=[phrase(category),phrase(theme),colorKey(color),phrase(group),phrase(room),phrase(functionId),phrase(buildType),phrase(pack),phrase(tier),phrase(primaryGroup)];
    const keywords=[...new Set(words(original))].slice(0,MAX_QUERY_TOKENS);
    const q=keywords.join(' '),exactId=byId.get(original.trim());
    const matches=memo(resultCache,JSON.stringify([q,present]),()=>{
      const filters=[categories,themes,colors,groups,rooms,functions,buildTypes,packs,tiers,primaryGroups];
      const lists=present.flatMap((v,i)=>v?[filters[i].get(v)]:[]).concat(keywords.map(tokenPostings));
      if(!lists.length)return all;
      lists.sort((a,b)=>a.length-b.length);
      let result=lists[0];
      for(let i=1;i<lists.length&&result.length;i++)result=intersect(result,lists[i]);
      if(!q||!result.length)return result;
      const buckets=Array.from({length:8},()=>[]);
      for(const i of result)buckets[foundRank(rows[i],q,keywords)].push(i);
      return buckets.flat();
    });
    // The normalized key may combine IDs differing only by punctuation.
    // Prefer the exact literal item (if it satisfies all active filters).
    const foundExact=exactId?matches.findIndex(i=>rows[i].item===exactId):-1;
    const total=matches.length,pages=Math.max(1,Math.ceil(total/limit));
    const currentPage=Math.min(pages-1,Math.max(0,Number.isFinite(page)?Math.trunc(page):0));
    const start=currentPage*limit,end=Math.min(start+limit,total);
    const pageItems=[];
    for(let i=start;i<end;i++){
      const ord=foundExact>0?(i===0?foundExact:i<=foundExact?i-1:i):i;
      pageItems.push(rows[matches[ord]].item);
    }
    return Object.freeze({items:Object.freeze(pageItems),total,page:currentPage,pages,pageSize:limit});
  }
  const index=Object.freeze({
    search,get:id=>byId.get(id)||null,
    categories:categories.display(),themes:themes.display(),colors:colors.display(),
    rooms:rooms.display(),functions:functions.display(),buildTypes:buildTypes.display(),packs:packs.display(),tiers:tiers.display(),primaryGroups:primaryGroups.display(),
  });
  instances.set(items,index);
  return index;
}
