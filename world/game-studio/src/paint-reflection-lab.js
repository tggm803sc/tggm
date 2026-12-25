import { PAINT_SWATCHES,PAINT_FIELDS,PAINT_LIGHTS,PAINT_VIEWS,STOCK_PAINT,paintDraft,paintReviewRecord } from './paint-reflection-domain.js';
import './paint-reflection-lab.css';

export function mountPaintReflectionLab(root=document,after=null){
  const anchor=after||root.getElementById('ai-build-desk');
  if(!anchor||root.getElementById('motors-paint-lab'))return;
  const lab=root.createElement('section');lab.id='motors-paint-lab';lab.className='panel motors-paint';
  lab.setAttribute('aria-labelledby','motors-paint-title');
  lab.innerHTML=`
    <div class="section-head"><div><span class="eyebrow">TGG MOTORS · DISPOSABLE BROWSER REVIEW</span>
    <h2 id="motors-paint-title">Paint &amp; Reflection Lab</h2>
    <p>Work on the original Meridian Horizon in a standalone Game Studio render. Compare true PBR paint under three original reflection rigs. No career vehicle or save is loaded or changed.</p></div></div>
    <div class="actions"><button id="paint-open" class="button primary" type="button">Open 3D paint preview</button><button id="paint-close" class="button secondary" type="button" hidden>Close preview</button></div>
    <p id="paint-status" class="note" role="status" aria-live="polite">Preview paused. It creates a renderer only when opened.</p>
    <div id="paint-workspace" hidden><div class="paint-top"><div class="paint-stage">
      <div class="paint-stage-label"><span>MERIDIAN HORIZON</span><strong id="paint-mode-label">DRAFT</strong></div>
      <div id="paint-canvas" class="paint-canvas" role="img" aria-label="Meridian Horizon interactive materials render"></div>
      <div class="paint-camera"><label>View <select id="paint-view"><option value="front-quarter">Front quarter</option><option value="side">Side profile</option><option value="rear-quarter">Rear quarter</option></select></label>
      <button id="paint-sweep" type="button" class="button secondary">Playtest 3 angles</button></div>
      <p class="note">Rendered material sweep, not a driving or physics test.</p>
    </div><form id="paint-form" class="paint-tools">
      <fieldset><legend>Body color · stock and original garage swatches</legend><div id="paint-swatches" class="paint-swatches"></div>
      <label>Custom body color<input type="color" id="paint-color" value="#77857a"></label></fieldset>
      <fieldset><legend>Physical paint layers</legend><div id="paint-fields"></div></fieldset>
      <fieldset><legend>Reflection environment</legend><label>Lighting rig<select id="paint-light"><option value="studio">Studio softbox</option><option value="daylight">Carolina daylight</option><option value="night">Night signage</option></select></label>
      <p class="note">Original procedural environment probes; no external HDR files.</p></fieldset>
      <div class="actions"><button id="paint-compare" type="button" class="button secondary" aria-pressed="false">Compare stock</button><button id="paint-reset" type="button" class="button secondary">Reset draft</button><button id="paint-export" type="button" class="button secondary">Export review JSON</button></div>
    </form></div>
    <details><summary>Render properties and review receipt</summary><pre id="paint-proof" tabindex="0"></pre><pre id="paint-sweep-proof" tabindex="0"></pre></details></div>`;
  anchor.after(lab);
  const $=selector=>lab.querySelector(selector),open=$('#paint-open'),close=$('#paint-close'),workspace=$('#paint-workspace'),status=$('#paint-status');
  let preview=null,draft=paintDraft(),compare=false,busy=false,version=0;
  const fields=$('#paint-fields');
  for(const [name,spec] of Object.entries(PAINT_FIELDS)){
    const label=root.createElement('label');label.textContent=spec.label+' ';
    const value=root.createElement('output');value.id='paint-value-'+name;label.append(value);
    const input=root.createElement('input');input.type='range';input.min=String(spec.min);input.max=String(spec.max);input.step=String(spec.step);input.id='paint-'+name;
    label.append(input);fields.append(label);
    input.addEventListener('input',()=>{draft=paintDraft({...draft,[name]:Number(input.value)});update();});
  }
  const swatches=[{id:'stock',label:'Horizon stock',hex:STOCK_PAINT.color},...PAINT_SWATCHES];
  for(const swatch of swatches){
    const button=root.createElement('button');button.type='button';button.className='paint-swatch';button.setAttribute('aria-label',swatch.label+' paint');
    const chip=root.createElement('span');chip.style.backgroundColor=swatch.hex;chip.setAttribute('aria-hidden','true');
    button.append(chip,root.createTextNode(swatch.label));button.addEventListener('click',()=>{draft=paintDraft({...draft,color:swatch.hex});update();});$('#paint-swatches').append(button);
  }
  function controls(){
    $('#paint-color').value=draft.color;
    for(const key of Object.keys(PAINT_FIELDS)){$('#paint-'+key).value=String(draft[key]);$('#paint-value-'+key).value=draft[key].toFixed(3);}
    $('#paint-light').value=draft.light;
    $('#paint-compare').setAttribute('aria-pressed',String(compare));$('#paint-compare').textContent=compare?'Show draft':'Compare stock';
    $('#paint-mode-label').textContent=compare?'STOCK · SAME LIGHT':'DRAFT';
  }
  function report(snapshot){if(snapshot)$('#paint-proof').textContent=JSON.stringify({mode:compare?'stock':'draft',...snapshot},null,2);}
  function update(){controls();if(preview)report(preview.apply(compare?{...STOCK_PAINT,light:draft.light}:draft));}
  $('#paint-form').addEventListener('submit',event=>event.preventDefault());
  $('#paint-color').addEventListener('input',e=>{draft=paintDraft({...draft,color:e.target.value});update();});
  $('#paint-light').addEventListener('change',e=>{if(PAINT_LIGHTS.includes(e.target.value)){draft=paintDraft({...draft,light:e.target.value});update();}});
  $('#paint-view').addEventListener('change',e=>report(preview?.setView(e.target.value)));
  $('#paint-compare').addEventListener('click',()=>{compare=!compare;update();});
  $('#paint-reset').addEventListener('click',()=>{draft=paintDraft();compare=false;$('#paint-view').value=PAINT_VIEWS[0];preview?.setView(PAINT_VIEWS[0]);$('#paint-sweep-proof').textContent='';update();status.textContent='Draft reset to the original stock finish.';});
  $('#paint-export').addEventListener('click',()=>{
    const blob=new Blob([JSON.stringify(paintReviewRecord(draft),null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=root.createElement('a');link.href=url;link.download='tgg-meridian-horizon-paint-review.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent='Review JSON exported locally. No career or production write.';
  });
  $('#paint-sweep').addEventListener('click',async()=>{
    if(!preview||busy)return;busy=true;const current=preview,button=$('#paint-sweep'),samples=[];button.disabled=true;
    try{
      for(const view of PAINT_VIEWS){if(current!==preview)return;$('#paint-view').value=view;const proof=current.setView(view);if(!proof?.drawCalls||!proof.triangles)throw Error('Render did not produce geometry');samples.push(proof);report(proof);await new Promise(r=>requestAnimationFrame(r));}
      $('#paint-sweep-proof').textContent=JSON.stringify({scope:'material-render-only',samples},null,2);
      status.textContent='Three actual preview angles rendered. No driving or physics test performed.';
    }catch(err){status.textContent='Preview sweep stopped: '+err.message;}finally{busy=false;button.disabled=false;}
  });
  function stop(){version++;preview?.dispose();preview=null;workspace.hidden=true;close.hidden=true;open.disabled=false;$('#paint-proof').textContent='';$('#paint-sweep-proof').textContent='';status.textContent='Preview closed. Disposable draft retained in this tab only.';}
  open.addEventListener('click',async()=>{
    if(preview)return;const my=++version;open.disabled=true;close.hidden=false;workspace.hidden=false;status.textContent='Preparing original Meridian Horizon renderer…';
    try{
      const {createPaintPreview}=await import('./paint-reflection-renderer.js');
      if(my!==version)return;preview=createPaintPreview($('#paint-canvas'));update();
      status.textContent='3D preview ready. Edit the disposable finish; compare stock in the same lighting.';
    }catch(err){if(my===version){stop();status.textContent='3D preview unavailable: '+err.message;}}
  });
  close.addEventListener('click',stop);
  root.defaultView?.addEventListener('pagehide',stop,{once:true});controls();
}
