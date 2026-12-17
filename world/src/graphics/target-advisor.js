/** Deterministic, offline planning; never a hardware benchmark or AI model. */
import { budgetReport } from './presets.js';

export const TARGET_NAMES=Object.freeze({pc:'Desktop PC',mobile:'Android phone'});
const RECOMMENDATIONS=Object.freeze({
 triangles:'Reduce static mesh complexity or choose a lower-detail LOD.',
 drawCalls:'Merge compatible static pieces or reduce material slots.',
 texture:'Resize texture maps to the target’s maximum; review legibility in preview.',
 bytes:'Reduce texture or geometry payload before packaging.',
});
const finite=n=>Number.isFinite(n)&&n>=0;
export function browserTargetHint({platform='',mobile=false,compactTouch=false}={}) {
 if(platform.toLowerCase()==='android')return {profile:'mobile',label:'Browser reports Android; this is not a hardware test.'};
 if(mobile||compactTouch)return {profile:'mobile',label:'Browser looks phone-sized and touch-friendly; OS and performance are not confirmed.'};
 if(/^(windows|macos|linux|chrome os)$/i.test(platform))return {profile:'pc',label:'Browser reports a desktop platform; this is not a hardware test.'};
 return {profile:'pc',label:'Browser platform unknown; Desktop PC is a starting target, not a device detection.'};
}
export function assessTarget(stats, profile) {
 if(!Object.hasOwn(TARGET_NAMES,profile))throw new Error('Unknown target profile.');
 const known={
  triangles:finite(stats?.triangles),drawCalls:finite(stats?.drawCalls),bytes:finite(stats?.bytes)&&stats.bytes>0,
  texture:stats?.textures?.count===0||(finite(stats?.textures?.maxSize)&&stats.textures.maxSize>0&&
    (!Array.isArray(stats.textures.list)||stats.textures.list.every(t=>finite(t.width)&&t.width>0&&finite(t.height)&&t.height>0))),
 };
 const rows=budgetReport(stats,profile).rows.map(row=>({...row,state:!known[row.id]?'unknown':row.ok?'within':'over'}));
 const over=rows.filter(row=>row.state==='over'),unknown=rows.filter(row=>row.state==='unknown');
 return {rows,status:over.length?'over':unknown.length?'unknown':'within',
  recommendations:over.map(row=>RECOMMENDATIONS[row.id])};
}
