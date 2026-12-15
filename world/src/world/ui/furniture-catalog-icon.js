// Original flat catalogue illustrations. Icons identify existing procedural
// furniture forms; they are not 3D assets or generated images.
const forms=Object.freeze({
 chair:'<path class="shade" d="M22 47v-8h51v8m-47-8V17h31l10 22z"/><path class="main" d="M13 26h10v16h44V26h12v24H13z"/><path class="line" d="M18 50v9m56-9v9"/>',
 stool:'<path class="line" d="M33 31 27 57m22-26 0 27m15-27 6 26m-40-12h38"/><ellipse class="shade" cx="49" cy="27" rx="23" ry="11"/><ellipse class="main" cx="49" cy="23" rx="23" ry="9"/>',
 table:'<path class="line" d="m28 29-4 29m20-24-2 22m29-28 4 29m-21-20 4 19"/><path class="shade" d="m20 25 22-12 37 10-1 8-25 12-34-11z"/><path class="main" d="m20 25 22-12 37 10-26 13z"/>',
 sofa:'<path class="shade" d="M16 46V22h63v24z"/><path class="main" d="M9 34h11v11h56V34h11v20H9z"/><path class="line" d="M45 27v18M15 54v6m66-6v6"/>',
 desk:'<path class="line" d="M16 33v25m12-22v17m52-26v27m-11-19v23"/><path class="shade" d="m10 29 31-15 44 8v7L58 43 10 36z"/><path class="main" d="m10 29 31-15 44 8-27 14z"/><path class="line" d="m56 30 13-6"/>',
 bed:'<path class="shade" d="M16 36V15l39-4v27z"/><path class="shade" d="m16 43 39-12 27 17v8l-39 6-27-11z"/><path class="main" d="m16 38 39-11 27 20-39 10z"/><path fill="#e8ded0" d="m21 36 32-9 9 6-34 9z"/>',
 shelf:'<path class="shade" d="M24 9h46v49H24z"/><path class="main" d="M22 9h5v49h-5zm46 0h5v49h-5zM25 9h45v5H25zm0 15h45v4H25zm0 15h45v4H25zm0 15h45v4H25z"/><path class="line" d="M34 17v7m5-7v7m20 8v7m-9 8v7m-5-7v7"/>',
 dresser:'<path class="shade" d="M20 14h55v42H20z"/><path class="main" d="M24 17h47v10H24zm0 13h47v10H24zm0 13h47v10H24z"/><path class="line" d="M44 22h7m-7 13h7m-7 13h7"/>',
 plant:'<path class="shade" d="M34 42h28l-5 15H39z"/><ellipse class="main" cx="48" cy="42" rx="14" ry="5"/><path class="line" d="M48 41V18m0 17 13-12m-13 8L34 19"/><path fill="#70a77c" d="M48 26c-10-2-12-10-13-15 9 1 15 6 13 15zm3 6c-1-11 7-15 15-14-2 8-8 13-15 14zm-9 4c-11 0-16-5-18-13 10 1 16 5 18 13z"/>',
 bench:'<path class="line" d="M24 38v18m47-18v18m-35-20v15m42-18v18"/><path class="shade" d="m16 32 15-10 51 6v7l-15 11-51-7z"/><path class="main" d="m16 32 15-10 51 6-15 11z"/>',
});
const starter=Object.freeze({'two-seat-sofa':'sofa','lounge-chair':'chair','studio-stool':'stool','side-table':'table'});
export function furnitureIcon(item){
 const form=Object.hasOwn(forms,item?.shape)?item.shape:Object.hasOwn(starter,item?.id)?starter[item.id]:null;
 if(!form)return null;
 const finish=Number.isInteger(item.color)&&item.color>=0&&item.color<=0xffffff?item.color:0x8799aa;
 return {form,color:'#'+finish.toString(16).padStart(6,'0')};
}
export function createFurnitureIcon(doc,item){
 const spec=furnitureIcon(item);
 if(!spec)return null;
 const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 96 66');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('focusable','false');
 svg.dataset.furnitureForm=spec.form;
 // All element markup is chosen from the fixed table above. Catalogue names,
 // colours and user input are never interpolated into markup.
 svg.innerHTML='<ellipse cx="48" cy="59" rx="40" ry="5" fill="#101720"/>'+forms[spec.form];
 for(const el of svg.querySelectorAll('.main,.shade,.line')){
  const line=el.classList.contains('line');
  el.setAttribute('fill',line?'none':spec.color);
  el.setAttribute('stroke',line?'#c1c9d3':'#111823');
  el.setAttribute('stroke-width',line?'2.5':'1');
  el.setAttribute('stroke-linejoin','round');
  el.setAttribute('stroke-linecap','round');
  if(el.classList.contains('shade'))el.setAttribute('opacity','.72');
 }
 return svg;
}
