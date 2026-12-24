import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export const contract=JSON.parse(readFileSync(new URL('./wrestling.v1.json',import.meta.url),'utf8'));
export const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
export const receipt=x=>createHash('sha256').update(canonical(x)).digest('hex');
export function validate(c){
 if(c.schema!=='tgg.wrestling.v1'||c.revision!==1)throw Error('contract version');
 for(const id of ['powerhouse','high-flyer','technician','brawler'])for(const k of ['strike','grapple','aerial','submission','hardcore','stamina','charisma']){
   const v=c.archetypes[id]?.[k];if(!Number.isInteger(v)||v<0||v>100)throw Error('attribute '+id+'/'+k);
 }
 for(const id of ['grappling','timing','arcade','hardcore','tactical']){
   const s=c.styles[id];if(!s||!['speed','damage','cost','cooldown'].every(k=>Number.isFinite(s[k])&&s[k]>0)||!Number.isFinite(s.timingWindow)||s.timingWindow<0||!Number.isInteger(s.special)||s.special<0||s.special>100)throw Error('style '+id);
 }
 if(c.integration.saveNamespace!=='tgg-ring-2027-v1'||c.integration.lifeSchema!=='tgg.life.v1')throw Error('save isolation');
 if(new Set(c.territories.map(t=>t.id)).size!==c.territories.length||c.territories.some(t=>!c.styles[t.style]||t.ringShape!=='4_sided'))throw Error('territories');
 for(const [id,r] of Object.entries(c.rulesets))if(!Number.isInteger(r.duration)||r.duration<=0||typeof r.dqEnabled!=='boolean'||!r.winConditions?.length||r.winConditions.some(x=>!['pinfall','ko','submission','points','over_top_rope'].includes(x)))throw Error('ruleset '+id);
 return true;
}
export function seeded(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n;};}
export function resolveCollision(a,b){
 let dx=b.x-a.x,dz=b.z-a.z;
 if(Math.abs(dx)>=900||Math.abs(dz)>=900)return;
 let axis=Math.abs(dx)>=Math.abs(dz)?'x':'z',d=axis==='x'?dx:dz,sign=d<0?-1:1,push=900-Math.abs(d);
 a[axis]-=sign*Math.floor(push/2);b[axis]+=sign*Math.ceil(push/2);
}
export function eliminateOutside(actors){return actors.filter(a=>!a.out&&(Math.abs(a.x)>4550||Math.abs(a.z)>4550)).map(a=>{a.out=true;return a.id;});}
export function strike(a,b,kind,style){
 if(a.out||b.out||a.cooldown||Math.abs(a.x-b.x)+Math.abs(a.z-b.z)>1800)return false;
 if(kind==='finisher'&&a.momentum<style.special)return false;
 const damage=Math.round((kind==='finisher'?30:kind==='grapple'?15:9)*style.damage);
 b.hp=Math.max(0,b.hp-damage);a.cooldown=Math.round(30*style.cooldown);
 a.momentum=kind==='finisher'?a.momentum-style.special:Math.min(100,a.momentum+20);
 if(kind==='finisher'){const dx=b.x-a.x,dz=b.z-a.z,axis=Math.abs(dx)>=Math.abs(dz)?'x':'z';b[axis]+=Math.sign(b[axis]-a[axis]||1)*1800;}
 if(b.hp===0)b.out=true;
 return true;
}
export function simulateRumble(seed=7,styleId='grappling',count=4){
 if(!Number.isInteger(count)||count<2||count>8)throw Error('actor count');
 const style=contract.styles[styleId];if(!style||styleId==='tactical')throw Error('simulation style');
 const rnd=seeded(seed),actors=Array.from({length:count},(_,i)=>({id:'w'+i,x:(i%2?1:-1)*(1000+Math.floor(i/2)*350),z:(i%4<2?-1:1)*1000,hp:100,momentum:0,cooldown:0,out:false})),events=[];
 let tick=0;
 for(;tick<60*180&&actors.filter(a=>!a.out).length>1;tick++){
   const alive=actors.filter(a=>!a.out);
   for(const a of alive){if(a.out)continue;a.cooldown=Math.max(0,a.cooldown-1);const b=alive.filter(z=>z!==a&&!z.out).sort((x,y)=>Math.abs(a.x-x.x)+Math.abs(a.z-x.z)-Math.abs(a.x-y.x)-Math.abs(a.z-y.z)||x.id.localeCompare(y.id))[0];if(!b)continue;
   const d=Math.abs(a.x-b.x)+Math.abs(a.z-b.z);if(d>1200){const speed=Math.round(48*style.speed);a.x+=Math.sign(b.x-a.x)*Math.min(speed,Math.abs(b.x-a.x));a.z+=Math.sign(b.z-a.z)*Math.min(speed,Math.abs(b.z-a.z));}
   else if(!a.cooldown){const kind=a.momentum>=style.special?'finisher':rnd()%3?'strike':'grapple';if(strike(a,b,kind,style))events.push([tick,a.id,b.id,kind,b.hp]);}}
   for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++)if(!alive[i].out&&!alive[j].out)resolveCollision(alive[i],alive[j]);
   for(const id of eliminateOutside(actors))events.push([tick,id,'ring-out']);
 }
 const survivors=actors.filter(a=>!a.out);return {schema:contract.schema,seed,style:styleId,tick,winner:survivors.length===1?survivors[0].id:null,actors,events};
}
