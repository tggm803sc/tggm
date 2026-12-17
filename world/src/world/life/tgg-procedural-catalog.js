/**
 * 125 original model recipes × 8 themes × 5 signature variants.
 * Only data is expanded. Three.js geometry is built for a preview or a placed
 * instance, never for the catalog. Stable IDs are the save format.
 */
import { TGG_PROCEDURAL_ARCHETYPES } from './tgg-procedural-archetypes.js';
const stable=(id,label,value)=>Object.freeze({id,label,...value});
export const TGG_CATALOG_SECTIONS=Object.freeze([
 'Studio 808','Living Room','Bedroom & Wardrobe','Kitchen & Dining','Bathroom & Wellness',
 'Gaming & Flex Props','Lighting','Decor & Plants','Outdoor & Yard','Walls/Floors/Doors/Windows',
]);
export const TGG_STYLE_THEMES=Object.freeze([
 stable('chester-classic','Chester Classic',{color:0xb29170,markup:1,comfort:2,hype:0,studio:0}),
 stable('streetwear-hype','Streetwear Hype',{color:0x946060,markup:1.14,comfort:0,hype:2,studio:0}),
 stable('studio-808-pro','Studio 808 Pro',{color:0x546173,markup:1.22,comfort:0,hype:0,studio:3}),
 stable('uptown-luxury','Uptown Luxury',{color:0xcbac80,markup:1.38,comfort:3,hype:2,studio:0}),
 stable('neon-cyberpunk','Neon Cyberpunk',{color:0x816ed2,markup:1.18,comfort:0,hype:3,studio:1}),
 stable('vintage-vinyl','Vintage Vinyl',{color:0xa6664b,markup:1.09,comfort:1,hype:1,studio:2}),
 stable('executive-mogul','Executive Mogul',{color:0x596569,markup:1.58,comfort:3,hype:3,studio:2}),
 stable('carolina-backyard','Carolina Backyard',{color:0x6d8e6a,markup:1.06,comfort:2,hype:1,studio:0}),
]);
export const TGG_SIGNATURE_VARIANTS=Object.freeze([
 stable('heritage','Heritage',{color:0xbd956d,roughness:.77,metalness:.02,multiplier:1}),
 stable('midnight','Midnight',{color:0x354259,roughness:.52,metalness:.09,multiplier:1.08}),
 stable('sienna','Sienna',{color:0xba6652,roughness:.56,metalness:.10,multiplier:1.13}),
 stable('mint','Mint',{color:0x639b8a,roughness:.44,metalness:.15,multiplier:1.16}),
 stable('studio-silver','Studio Silver',{color:0xb5b9c5,roughness:.35,metalness:.31,multiplier:1.22}),
]);
export const TGG_CUSTOM_FINISHES=Object.freeze([
 stable('original','Signature',{color:0,amount:0,roughness:null,metalness:null}),
 stable('catalog-natural','Natural satin',{color:0xc39a71,amount:.27,roughness:.74,metalness:.025}),
 stable('catalog-ink','Charcoal lacquer',{color:0x303245,amount:.39,roughness:.28,metalness:.10}),
 stable('catalog-patina','Cool metal',{color:0x789f9d,amount:.35,roughness:.39,metalness:.35}),
 stable('catalog-haze','Pearl woven',{color:0xe8dacd,amount:.29,roughness:.86,metalness:.03}),
]);
const colorMix=(a,b,t)=>[16,8,0].reduce((hex,shift)=>
 hex+(Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)<<shift),0);
const hex=color=>'#'+color.toString(16).padStart(6,'0');
export const catalogDefinitionId=(name,theme,signature)=>'tgg-pro-'+name+'-'+theme+'-'+signature;
function distinctColor(value,used){
 // Preserve the palette. In the rare case of a duplicate, nudge the RGB
 // value by one step so two materials on an archetype cannot be identical.
 let out=value;
 while(used.has(out))out=(out+1)&0xffffff;
 used.add(out);
 return out;
}
export const TGG_PROCEDURAL_ITEMS=Object.freeze(TGG_PROCEDURAL_ARCHETYPES.flatMap(archetype=>{
 const used=new Set();
 return TGG_STYLE_THEMES.flatMap(theme=>TGG_SIGNATURE_VARIANTS.map((signature,index)=>{
  const base=colorMix(colorMix(archetype.color??0x8b776a,theme.color,.57),signature.color,.39);
  const finishes=Object.freeze(TGG_CUSTOM_FINISHES.map(f=>Object.freeze({
   id:f.id,label:f.label,color:hex(distinctColor(colorMix(base,f.color,f.amount),used)),
   roughness:f.roughness??signature.roughness,metalness:f.metalness??signature.metalness,
  })));
  const archetypeId=archetype.id;
  const price=Math.max(10,Math.round((archetype.price??85)*theme.markup*signature.multiplier+(index+1)*2));
  const bonuses=Object.freeze({comfort:theme.comfort+(archetype.seatY?1:0),
   hype:theme.hype+(archetype.category==='Gaming & Flex Props'?1:0),
   studio:theme.studio+(archetype.category==='Studio 808'?1:0)});
  return Object.freeze({...archetype,id:catalogDefinitionId(archetypeId,theme.id,signature.id),archetypeId,
   label:theme.label+' '+archetype.label+' · '+signature.label,price,bonuses,finishOptions:finishes,
   color:parseInt(finishes[0].color.slice(1),16),colorId:signature.id,colorName:signature.label,
   theme:theme.id,themeName:theme.label,dockCategory:archetype.category,generated:true});
 }));
}));
export const TGG_VISUAL_COMBINATION_COUNT=TGG_PROCEDURAL_ITEMS.reduce((n,item)=>n+item.finishOptions.length,0);
export const proceduralFinish=(def,id)=>def?.finishOptions?.find(f=>f.id===id)??null;
