import { FACE_RIG_CONTROLS, STUDIO_APPEARANCE, defaultAvatarConfig } from '../avatar-config.js';
import { APPEARANCE_OPTIONS } from '../data/bible.js';
import { CAST_OUTFITS } from '../game/character-catalog.js';
import { DRIP_CATALOG } from '../avatar/drip.js';

export const POPULATION_REGIONS = Object.freeze([
  { id:'chester', label:'Chester', style:'Porch, park and market', tops:['chester-hoodie','chester-overshirt','808-tee','uptown-varsity'], bottoms:['chester-cargo','original','night-cargo'] },
  { id:'rock-hill', label:'Rock Hill', style:'Campus and Old Town', tops:['808-bomber','uptown-varsity','chester-overshirt','night-hoodie'], bottoms:['chester-cargo','uptown-shorts','original'] },
  { id:'charlotte', label:'Charlotte', style:'Uptown, court and studio', tops:['uptown-varsity','night-hoodie','808-bomber','808-tee'], bottoms:['uptown-shorts','night-cargo','original'] },
]);

export const populationLimit = mobile => mobile ? 12 : 32;
const ids = table => table.map(row=>row.id);
const hairstyles = ids(DRIP_CATALOG.hair).filter(id=>id!=='original');
const hairColors = ids(DRIP_CATALOG.hairColor).filter(id=>id!=='original');
const faceFields = ['jawWidth','chinWidth','cheek','browRidge','eyeSpacing','eyeSize','noseWidth','noseBridge','noseLength','mouthWidth','lipThickness','undertone']
  .filter(key=>Object.hasOwn(FACE_RIG_CONTROLS,key));

function hash(text) {
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return h>>>0;
}
function random(seed) {
  let n=seed>>>0;
  return ()=>{
    n=(n+0x6d2b79f5)|0;
    let x=Math.imul(n^(n>>>15),n|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
const pick=(next,list)=>list[Math.floor(next()*list.length)];
const round=x=>Math.round(x*100)/100;

/**
 * Cosmetic controls for fictional original people; no photos, personal data,
 * face classification, save writes, or run-time NPC spawning. Geography
 * influences wardrobe only, never skin, face or body distributions.
 */
export function generateHumanPopulation({region='chester',seed='TGG 803',count=8,mobile=false}={}) {
  const area=POPULATION_REGIONS.find(row=>row.id===region) || POPULATION_REGIONS[0];
  const key=String(seed??'').normalize('NFC').trim().slice(0,64)||'TGG 803';
  const size=Math.max(1,Math.min(populationLimit(mobile),Number.isFinite(Number(count))?Math.floor(Number(count)):8));
  return Array.from({length:size},(_,i)=>{
    const physical=random(hash('tgg-human-1:'+key+':body:'+i));
    const clothes=random(hash('tgg-human-1:'+key+':wear:'+area.id+':'+i));
    const label=area.label+' extra '+String(i+1).padStart(2,'0');
    const faceRig={};
    for(const field of faceFields){
      const spec=FACE_RIG_CONTROLS[field];
      // Moderate variation around each slider's midpoint rather than every
      // slider stacked at an extreme.
      faceRig[field]=round(spec.min+(spec.max-spec.min)*(.14+.72*(physical()+physical())/2));
    }
    const avatar=defaultAvatarConfig({
      name:label,bodySource:'procedural',identityId:'studio-2026',
      bodyType:pick(physical,ids(APPEARANCE_OPTIONS.bodyTypes)),castOutfit:pick(physical,CAST_OUTFITS),
      skin:pick(physical,ids(APPEARANCE_OPTIONS.skinTones)),
      face:pick(physical,ids(STUDIO_APPEARANCE.face)),
      eyes:pick(physical,ids(STUDIO_APPEARANCE.eyes).filter(x=>x!=='violet')),
      brow:pick(physical,ids(STUDIO_APPEARANCE.brow)),
      heightScale:round(.91+.18*physical()),buildScale:round(.9+.2*physical()),
      faceRig,drip:{
        top:pick(clothes,area.tops),bottom:pick(clothes,area.bottoms),
        sneakers:pick(clothes,ids(DRIP_CATALOG.sneakers)),hair:pick(physical,hairstyles),
        hairColor:pick(physical,hairColors),
        watch:pick(clothes,ids(DRIP_CATALOG.watch)),chain:pick(clothes,ids(DRIP_CATALOG.chain)),
      },
    });
    return {id:area.id+'-'+hash(key).toString(36)+'-'+String(i+1).padStart(2,'0'),
      region:area.id,regionalStyle:area.style,label,avatar};
  });
}
