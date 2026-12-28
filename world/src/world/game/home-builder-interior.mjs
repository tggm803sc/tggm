export const FINISHES=Object.freeze({wood:{color:'#79563c',roughness:.65},tile:{color:'#c5c3bb',roughness:.35},concrete:{color:'#888888',roughness:.85},paint:{color:'#e8dfcf',roughness:.8}});
export function setFinish(draft,roomId,surface,preset,color=FINISHES[preset]?.color){
 if(!draft.rooms.some(r=>r.id===roomId)||!['floor','wall','ceiling'].includes(surface)||!Object.hasOwn(FINISHES,preset)||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw new Error('Invalid finish');
 return {...draft,surfaces:[...draft.surfaces.filter(s=>s.roomId!==roomId||s.surface!==surface),{roomId,surface,preset,color,roughness:FINISHES[preset].roughness}]};
}
export function setRoomLight(draft,roomId,{on=true,intensity=1,kelvin=3000}={}){
 if(!draft.rooms.some(r=>r.id===roomId)||typeof on!=='boolean'||!Number.isFinite(intensity)||intensity<0||intensity>2||!Number.isFinite(kelvin)||kelvin<2200||kelvin>6500)throw new Error('Invalid light');
 const id='light:'+roomId;
 return {...draft,devices:[...draft.devices.filter(d=>d.id!==id),{id,roomId,on,intensity,kelvin}]};
}
