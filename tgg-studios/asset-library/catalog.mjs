import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const MAX_DEPTH=5, MAX_ENTRIES=1800, MAX_METADATA=512*1024;
const clean=s=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,180);
const id=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const EXTS=new Set(['.uasset','.umap','.fbx','.glb','.gltf','.blend','.obj','.usd','.usdz','.zip','.png','.jpg','.jpeg','.tga','.exr','.wav','.mp3','.uproject']);
const modelExts=['.fbx','.glb','.gltf','.blend','.obj','.usd','.usdz'];
const rootTypes=new Set(['unreal-engine','blender','fbx','gltf','glb','obj','unity','usd']);
function dirs(p){try{if(!isSafeDir(p))return [];return fs.readdirSync(p,{withFileTypes:true}).filter(e=>e.isDirectory()&&!e.isSymbolicLink()).sort((a,b)=>a.name.localeCompare(b.name))}catch{return []}}
function isSafeDir(p){try{const st=fs.lstatSync(p);return st.isDirectory()&&!st.isSymbolicLink()}catch{return false}}
function metadata(p) {
  try{
    const st=fs.lstatSync(p); if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_METADATA)return null;
    const j=JSON.parse(fs.readFileSync(p,'utf8')); if(j.assetNamespace!=='fab'||!j.listing||typeof j.listing.title!=='string')return null;
    return {title:clean(j.listing.title),listingId:typeof j.listing.uid==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(j.listing.uid)?j.listing.uid:null,
      noAI:typeof j.listing.isAiForbidden==='boolean'?j.listing.isAiForbidden:null,aiGenerated:typeof j.listing.isAiGenerated==='boolean'?j.listing.isAiGenerated:null,
      format:rootTypes.has(j.format)?j.format:null};
  }catch{return null}
}
export function categorize(title){
  const t=title.toLowerCase();
  if(/animation|anims|motion|movement/.test(t))return 'Animation';
  if(/character|human|people|girl|woman|muscle.man|paragon|npc|avatar|rigged|city.folks/.test(t))return 'Characters';
  if(/vehicle|car.deal|car\b|truck|train|subway|phoenix.gt/.test(t))return 'Vehicles & Transit';
  if(/bed|room|furniture|laundry|booth|interior|diner|cafe|shop|plasma.tv|cigar/.test(t))return 'Interiors';
  if(/street|building|city|urban|courtyard|cabin|tunnel|construction|warehouse|factory|mountain|ruin/.test(t))return 'Environment';
  if(/plant|tree|cloud|bilberry|foliage/.test(t))return 'Nature';
  if(/guitar|drum|speaker|microphone|stage/.test(t))return 'Music & Stage';
  if(/template|sample|platformer|prototype|bundle|game/.test(t))return 'Templates';
  return 'Other / Review';
}
function localThumbnail(p) {
  try {
    const stat=fs.lstatSync(p);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>512*1024||stat.size<8)return null;
    const bytes=fs.readFileSync(p);
    const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    return png||jpeg?'data:image/'+(png?'png':'jpeg')+';base64,'+bytes.toString('base64'):null;
  }catch{return null}
}
function scanPackage(folder) {
  const counts={},formats=new Set(),meta=[];let seen=0,limited=false,manifest=false,preview=null;
  const queue=[{dir:folder,depth:0}];
  while(queue.length){
    const {dir,depth}=queue.shift();let entries;
    try{entries=fs.readdirSync(dir,{withFileTypes:true})}catch{limited=true;continue}
    entries.sort((a,b)=>a.name.localeCompare(b.name));
    for(const e of entries){
      if(++seen>MAX_ENTRIES){limited=true;queue.length=0;break}
      if(e.isSymbolicLink())continue;
      const p=path.join(dir,e.name);
      if(e.isDirectory()){
        if(depth===0&&rootTypes.has(e.name))formats.add(e.name);
        if(depth<MAX_DEPTH)queue.push({dir:p,depth:depth+1});else limited=true;
      } else if(e.isFile()){
        const ext=path.extname(e.name).toLowerCase();
        if(EXTS.has(ext))counts[ext]=(counts[ext]??0)+1;
        if(e.name==='manifest')manifest=true;
        if(!preview&&depth<=2&&/^(thumbnail\.(jpe?g|png))$/i.test(e.name))preview=localThumbnail(p);
        if(e.name==='metadata'&&depth<=2){const m=metadata(p);if(m){meta.push(m);if(m.format)formats.add(m.format)}}
      }
    }
  }
  const direct=modelExts.some(x=>counts[x]);const engine=!!(counts['.uasset']||counts['.umap']||counts['.uproject']);const archive=!!counts['.zip'];
  return {counts,formats:[...formats].sort(),meta,preview,scanLimited:limited,sampledEntries:Math.min(seen,MAX_ENTRIES),presence:direct?'SOURCE_FILE_FOUND':engine?'ENGINE_PACKAGE_FOUND':archive?'ARCHIVE_FOUND':manifest?'MANIFEST_ONLY':'CACHE_ENTRY_ONLY'};
}
export function scanVault(roots, {now=new Date().toISOString()}={}) {
  if(!Array.isArray(roots)||!roots.length||roots.length>8)throw Error('Supply 1–8 explicit VaultCache roots');
  const catalog=new Map(),rootSeen=new Set(),checked=[];
  for(const rootIn of roots) {
    const root=path.resolve(rootIn);
    if(path.basename(root).toLowerCase()!=='vaultcache')throw Error('Only explicitly selected VaultCache roots are allowed');
    if(!isSafeDir(root))continue;
    const actual=fs.realpathSync(root),rootKey=process.platform==='win32'?actual.toLowerCase():actual;
    if(rootSeen.has(rootKey))continue;rootSeen.add(rootKey);checked.push(actual);
    const packages=[...dirs(root).filter(e=>e.name!=='FabLibrary').map(e=>({e,base:root,kind:'vault'})),...dirs(path.join(root,'FabLibrary')).map(e=>({e,base:path.join(root,'FabLibrary'),kind:'fab'}))];
    for(const {e,base,kind} of packages){
      const folder=path.join(base,e.name);if(!isSafeDir(folder))continue;
      const scanned=scanPackage(folder);const m=scanned.meta[0];
      const key=kind+':'+(m?.listingId||e.name.toLowerCase());const title=m?.title||clean(e.name.replace(/-[a-f0-9]{8}$/i,'').replaceAll('_',' '));
      const row=catalog.get(key)??{id:id(key),title,category:categorize(title),origin:kind==='fab'?'Fab cache':'Epic vault cache',listingId:m?.listingId??null,noAI:m?.noAI??null,aiGenerated:m?.aiGenerated??null,license:'UNVERIFIED',rights:'Owner review required. A cached item does not prove entitlement or license.',locations:[],formats:[],counts:{},preview:null,presence:'CACHE_ENTRY_ONLY',scanLimited:false};
      if(scanned.meta.some(x=>x.noAI===true))row.noAI=true;
      if(row.noAI===null&&scanned.meta.some(x=>x.noAI===false))row.noAI=false;
      row.locations.push({root:actual,folder,presence:scanned.presence,sampledEntries:scanned.sampledEntries});
      row.formats=[...new Set([...row.formats,...scanned.formats])].sort();
      for(const [ext,n] of Object.entries(scanned.counts))row.counts[ext]=(row.counts[ext]??0)+n;
      const rank=['CACHE_ENTRY_ONLY','MANIFEST_ONLY','ARCHIVE_FOUND','ENGINE_PACKAGE_FOUND','SOURCE_FILE_FOUND'];if(rank.indexOf(scanned.presence)>rank.indexOf(row.presence))row.presence=scanned.presence;
      if(!row.preview&&scanned.preview)row.preview=scanned.preview;
      row.scanLimited||=scanned.scanLimited;catalog.set(key,row);
    }
  }
  if(!checked.length)throw Error('No reachable vault roots');
  const assets=[...catalog.values()].sort((a,b)=>a.title.localeCompare(b.title));
  return {schema:'tgg.asset-library.catalog.v1',generatedAt:now,private:true,rootCount:checked.length,assetCount:assets.length,assets,notes:'Cache metadata only; duplicate names across Fab and Epic containers may represent the same listing. No file contents copied, source asset uploaded, license inferred, imported or approved.'};
}
export function reviewPacket(asset){
  return {schema:'tgg.asset-library.review.v1',assetId:asset.id,title:asset.title,category:asset.category,listingId:asset.listingId,origin:asset.origin,formats:asset.formats,sourcePresence:asset.presence,license:'UNVERIFIED',aiProcessing:'BLOCKED_PENDING_RIGHTS',standaloneRedistribution:false,ownerReviewRequired:true,importAuthorized:false,requestedNextStep:'Verify acquired listing license and destination project; inspect source in a disposable workspace.'};
}
function serial(value){return JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029')}
export function makeDashboard(catalog,{includeLocations=true}={}) {
  const data={...catalog,assets:catalog.assets.map(a=>({...a,preview:includeLocations?a.preview:null,locations:includeLocations?a.locations:a.locations.map(l=>({presence:l.presence,sampledEntries:l.sampledEntries}))}))};
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; connect-src \'none\'"><title>TGG Asset Library</title><style>'+CSS+'</style></head><body><header><div class="brand">TGG <span>ASSET LIBRARY</span></div><small>PRIVATE STUDIO 2027 · LOCAL CACHE INVENTORY</small><h1>Your game assets, organized.</h1><p>Search your downloaded catalog. Review rights before importing. Nothing is uploaded.</p></header><main><section class="stats" id="stats"></section><section class="tools"><input type="search" id="search" placeholder="Search characters, cars, studios…" aria-label="Search assets"><select id="category" aria-label="Category"><option value="">All categories</option></select><select id="presence" aria-label="Local status"><option value="">All cache states</option><option value="SOURCE_FILE_FOUND">Source file found</option><option value="ENGINE_PACKAGE_FOUND">Engine package found</option><option value="MANIFEST_ONLY">Manifest only</option><option value="ARCHIVE_FOUND">Archive found</option><option value="CACHE_ENTRY_ONLY">Cache entry only</option></select></section><p id="count"></p><div id="cards" class="grid"></div><aside id="detail" hidden><button id="close">Close</button><h2 id="name"></h2><pre id="info"></pre><button id="export">Export review request</button></aside></main><footer>Read-only catalog · Fab license must be verified individually · no standalone redistribution · no AI asset ingestion</footer><script id="catalog" type="application/json">'+serial(data)+'</script><script>'+JS+'</script></body></html>';
}
const CSS=':root{color-scheme:dark;--gold:#e2b75f;--line:#3a3429;background:#101013;color:#f5f2ed;font:15px system-ui,sans-serif}*{box-sizing:border-box}body{margin:0}header{padding:28px max(20px,5vw);background:linear-gradient(135deg,#272018,#111114);border-bottom:1px solid var(--line)}.brand{font-size:25px;font-weight:900;color:var(--gold);letter-spacing:.08em}.brand span{color:#fff;font-size:16px}small{color:#c9ae79}h1{font-size:clamp(26px,5vw,44px);margin:16px 0 6px}p{color:#bbb5ae}main{padding:24px max(20px,5vw)}.stats,.tools{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px}.stat{min-width:130px;background:#1a191d;border:1px solid var(--line);border-radius:12px;padding:14px}.stat strong{display:block;color:var(--gold);font-size:24px}.tools input,.tools select{background:#1c1b21;border:1px solid #54472f;padding:13px;color:#fff;border-radius:9px}.tools input{flex:1;min-width:230px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.card{background:#1b1b20;border:1px solid var(--line);border-radius:12px;padding:16px;text-align:left;color:#fff;cursor:pointer;min-height:140px}.card:hover,.card:focus-visible{border-color:var(--gold)}.thumb{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;margin-bottom:10px;background:#111}.card strong{display:block;font-size:17px;margin:8px 0}.tag{font-size:11px;letter-spacing:.03em;color:var(--gold);text-transform:uppercase}.muted{color:#bcb6ad;font-size:13px}aside{position:fixed;inset:auto 20px 20px auto;max-width:min(520px,calc(100vw - 40px));width:100%;max-height:75vh;overflow:auto;background:#242229;border:1px solid var(--gold);padding:20px;border-radius:14px;box-shadow:0 0 40px #0009}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{font:inherit}aside button{border:1px solid var(--gold);background:#302919;color:#fff;border-radius:8px;padding:11px;cursor:pointer}footer{border-top:1px solid var(--line);padding:20px max(20px,5vw);font-size:12px;color:#a8a29c}@media(max-width:560px){.tools select{width:100%}.grid{grid-template-columns:1fr}}';
const JS=String.raw`const c=JSON.parse(document.getElementById("catalog").textContent),q=id=>document.getElementById(id),make=(tag,txt,cl)=>{const e=document.createElement(tag);e.textContent=txt;if(cl)e.className=cl;return e};const stat=(n,label)=>{const e=make("div","","stat");e.append(make("strong",n),make("span",label));q("stats").append(e)};stat(c.assetCount,"Catalog entries");stat(c.assets.filter(x=>x.presence==="SOURCE_FILE_FOUND").length,"Source files found");stat(c.assets.filter(x=>x.presence==="ENGINE_PACKAGE_FOUND").length,"Engine packages found");stat(c.assets.length,"License review pending");for(const x of [...new Set(c.assets.map(a=>a.category))].sort()){const o=make("option",x);o.value=x;q("category").append(o)}let current=null;function render(){const query=q("search").value.toLowerCase(),cat=q("category").value,p=q("presence").value;const rows=c.assets.filter(x=>(!cat||x.category===cat)&&(!p||x.presence===p)&&[x.title,x.category,x.formats.join(" ")].join(" ").toLowerCase().includes(query));q("count").textContent=rows.length+" of "+c.assetCount+" catalog entries";q("cards").replaceChildren();for(const x of rows){const b=make("button","","card");if(x.preview&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(x.preview)){const img=document.createElement("img");img.alt="Cached listing thumbnail";img.className="thumb";img.src=x.preview;img.loading="lazy";b.append(img)}b.append(make("span",x.category,"tag"),make("strong",x.title),make("div",x.presence.replaceAll("_"," "),"muted"),make("div","License review required · "+(x.noAI===true?"NoAI flagged":x.noAI===false?"NoAI not flagged":"NoAI unknown"),"muted"));b.addEventListener("click",()=>{current=x;q("detail").hidden=false;q("name").textContent=x.title;q("info").textContent="Category: "+x.category+"\nFormats: "+(x.formats.join(", ")||"Unknown")+"\nStatus: "+x.presence+"\nLicense: UNVERIFIED\nAI processing: BLOCKED_PENDING_RIGHTS\nScan limited: "+x.scanLimited+"\n"+x.locations.map(l=>l.folder||l.presence).join("\n");});q("cards").append(b)}}for(const n of ["search","category","presence"])q(n).addEventListener(n==="search"?"input":"change",render);q("close").onclick=()=>q("detail").hidden=true;q("export").onclick=()=>{if(!current)return;const o={schema:"tgg.asset-library.review.v1",assetId:current.id,title:current.title,category:current.category,listingId:current.listingId,origin:current.origin,formats:current.formats,sourcePresence:current.presence,license:"UNVERIFIED",aiProcessing:"BLOCKED_PENDING_RIGHTS",standaloneRedistribution:false,ownerReviewRequired:true,importAuthorized:false,requestedNextStep:"Verify acquired listing license and destination project; inspect source in a disposable workspace."};const u=URL.createObjectURL(new Blob([JSON.stringify(o,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="tgg-asset-review-"+current.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};render();`;
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const args=process.argv.slice(2),roots=[];let out;
  for(let i=0;i<args.length;i+=2){if(args[i]==='--root'&&args[i+1])roots.push(args[i+1]);else if(args[i]==='--output'&&args[i+1])out=path.resolve(args[i+1]);else throw Error('Usage: node catalog.mjs --root <VaultCache> [--root <VaultCache>] --output <new folder>')}
  if(!out||fs.existsSync(out))throw Error('output must be a new folder');
  if(roots.some(r=>{const rel=path.relative(path.resolve(r),out);return !rel||(!rel.startsWith('..')&&!path.isAbsolute(rel))}))throw Error('output cannot be inside a VaultCache root');
  const catalog=scanVault(roots);
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'catalog.local.json'),JSON.stringify(catalog,null,2),{flag:'wx'});
  fs.writeFileSync(path.join(out,'index.html'),makeDashboard(catalog),{flag:'wx'});
  fs.writeFileSync(path.join(out,'portable-review.html'),makeDashboard(catalog,{includeLocations:false}),{flag:'wx'});
  console.log(JSON.stringify({rootCount:catalog.rootCount,assetCount:catalog.assetCount,sourceFiles:catalog.assets.filter(a=>a.presence==='SOURCE_FILE_FOUND').length,enginePackages:catalog.assets.filter(a=>a.presence==='ENGINE_PACKAGE_FOUND').length,manifestOnly:catalog.assets.filter(a=>a.presence==='MANIFEST_ONLY').length,licenseUnverified:catalog.assetCount,categoryCounts:Object.fromEntries([...new Set(catalog.assets.map(a=>a.category))].map(k=>[k,catalog.assets.filter(a=>a.category===k).length]))},null,2));
 }catch(e){console.error(e.message);process.exitCode=1}
}
