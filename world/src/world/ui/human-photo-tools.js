import { h } from '../../ui/dom.js';
import { bakeFacePreview, clearPhotoCanvas, decodeLocalPhoto, FACE_GUIDES, GARMENTS } from '../avatar/human-photo-projection.js';
import './human-photo-tools.css';

/** Scoped adapter: callers display only the derived preview, not the input files. */
export function mountHumanPhotoTools(host, { onFace=()=>{},onArtwork=()=>{} }={}) {
  let disposed=false, face=null, art=null;
  const sources={front:null,side:null};
  const marks={front:[],side:[]};
  const revisions={front:0,side:0,art:0};
  const controls=[];
  const consent=h('input',{type:'checkbox'});
  const status=h('p',{role:'status','aria-live':'polite',text:'Photo tools are off.'});
  const canvas=h('canvas',{hidden:true,width:400,height:400,'aria-hidden':'true'});
  const guide=h('p',{text:'Choose a front photo first.'});
  const x=h('input',{type:'number',min:0,max:100,value:50,'aria-label':'Horizontal percentage'});
  const y=h('input',{type:'number',min:0,max:100,value:50,'aria-label':'Vertical percentage'});
  const coordinateControls=h('div',{class:'w-human-photo-row',hidden:true},
    h('label',{},'X % ',x),h('label',{},'Y % ',y),h('button',{type:'button',text:'Mark point',onclick:()=>{
      if(!x.value||!y.value)return;
      mark(Number(x.value)/100,Number(y.value)/100);
    }}));
  const garment=h('select',{'aria-label':'Artwork garment'},
    Object.entries(GARMENTS).map(([id,label])=>h('option',{value:id,text:label})));
  let active='front';
  const say=(text)=>{status.textContent=text;};
  function publishFace(next){
    const previous=face; face=next;
    try { onFace(next); } finally { clearPhotoCanvas(previous?.canvas); }
  }
  function publishArt(next){
    const previous=art; art=next;
    try { onArtwork(next); } finally { clearPhotoCanvas(previous?.canvas); }
  }
  function eraseSources(){
    for(const kind of ['front','side']){
      revisions[kind]++;
      clearPhotoCanvas(sources[kind]);
      sources[kind]=null; marks[kind]=[];
    }
    draw();
  }
  const clearSide=h('button',{type:'button',text:'Remove side photo',onclick:()=>{
    revisions.side++; clearPhotoCanvas(sources.side); sources.side=null; marks.side=[]; active='front'; draw();
  }});
  const undo=h('button',{type:'button',text:'Undo point',onclick:()=>{
    marks[active].pop(); draw();
  }});
  const apply=h('button',{type:'button',text:'Project onto 3D head',onclick:()=>{
    try {
      const baked=bakeFacePreview(sources.front,marks.front,sources.side,marks.side);
      publishFace(baked); eraseSources();
      say('Photo colour projected on the editable head. Skin shade matched from your marked cheek. Source photos cleared.');
    } catch(problem) {say(problem.message);}
  }});
  function draw(){
    const source=sources[active], points=marks[active];
    canvas.hidden=!source; coordinateControls.hidden=!source;
    canvas.width=source?.width||1; canvas.height=source?.height||1;
    undo.disabled=!consent.checked || !points.length;
    clearSide.disabled=!consent.checked || !sources.side;
    apply.disabled=!consent.checked || marks.front.length!==4 || Boolean(sources.side&&marks.side.length!==3);
    if(!source){guide.textContent='Choose a front photo first. A side photo is optional.';return;}
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source,0,0);
    points.forEach(([x,y],i)=>{
      const r=Math.max(4,source.width*.014);
      ctx.beginPath();ctx.arc(x*source.width,y*source.height,r,0,Math.PI*2);
      ctx.strokeStyle='#111827';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#79e7cc';ctx.fill();
      ctx.font='600 '+Math.max(12,2*r)+'px system-ui';
      ctx.fillStyle='#fff';ctx.strokeText(String(i+1),x*source.width+r,y*source.height+r);
      ctx.fillText(String(i+1),x*source.width+r,y*source.height+r);
    });
    const item=FACE_GUIDES[active][points.length];
    guide.textContent=item ? `${active==='front'?'Front':'Side'} · Point ${points.length+1} of ${FACE_GUIDES[active].length}: ${item.label}` :
      `${active==='front'?'Front':'Side'} points ready. ${apply.disabled ? 'Complete the other photo.' : 'Project when ready.'}`;
  }
  function mark(u,v){
    if(!consent.checked||!sources[active]||marks[active].length>=FACE_GUIDES[active].length||![u,v].every(p=>Number.isFinite(p)&&p>=0&&p<=1))return;
    marks[active].push([u,v]); draw();
  }
  canvas.addEventListener('click',event=>{
    const r=canvas.getBoundingClientRect();
    mark((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);
  });

  function fileControl(kind,label){
    const input=h('input',{type:'file',accept:'image/png,image/jpeg','aria-label':label});
    controls.push(input);
    input.addEventListener('change',async()=>{
      const file=input.files?.[0]; input.value='';
      if(!consent.checked||!file)return;
      const revision=++revisions[kind];
      say('Reading local image…');
      let newCanvas;
      try {
        newCanvas=await decodeLocalPhoto(file);
        if(disposed||!consent.checked||revisions[kind]!==revision){ clearPhotoCanvas(newCanvas);return; }
        if(kind==='art'){
          publishArt({canvas:newCanvas,garment:garment.value});
          say('Artwork ready for the selected garment. Choose the matching editable outfit in Studio.');
        } else {
          clearPhotoCanvas(sources[kind]); sources[kind]=newCanvas; marks[kind]=[]; active=kind;
          draw();say('Image ready. Mark the requested landmarks.');
        }
      } catch(problem) {
        if(!disposed&&revisions[kind]===revision)say(problem.message);
      }
    });
    return h('label',{},label,input);
  }

  const front=h('button',{type:'button',text:'Align front',onclick:()=>{active='front';draw();}});
  const side=h('button',{type:'button',text:'Align side',onclick:()=>{active='side';draw();}});
  const clearFace=h('button',{type:'button',text:'Clear face preview',onclick:()=>{
    eraseSources();publishFace(null);say('Face preview cleared.');
  }});
  const clearArt=h('button',{type:'button',text:'Clear artwork',onclick:()=>{
    revisions.art++;publishArt(null);say('Artwork cleared.');
  }});
  controls.push(front,side,garment,clearFace,clearArt);
  garment.addEventListener('change',()=>{
    if(!art)return;
    art={...art,garment:garment.value};
    onArtwork(art);
    say('Artwork assigned to the selected garment. Choose the matching editable outfit in Studio.');
  });
  const panel=h('details',{class:'w-human-photo-tools'},
    h('summary',{text:'Local Photo Projection & Custom Drip'}),
    h('p',{text:'Project colours onto the existing editable Studio head, not a reconstructed 3D likeness. The optional side photo is mirrored on both sides. Nothing is uploaded or saved; closing Studio clears the previews.'}),
    h('label',{},consent,' I agree to use my own photos and artwork I’m allowed to use.'),
    h('fieldset',{},h('legend',{text:'Manual face alignment'}),
      h('p',{text:'Use level, well-lit photos. Mark points on the image or enter X/Y percentages. Files must be PNG or JPEG (8 MB, 8 megapixels max).'}),
      fileControl('front','Front photo'),fileControl('side','Side photo (optional)'),
      h('div',{class:'w-human-photo-row'},front,side,clearSide),
      guide,canvas,coordinateControls,h('div',{class:'w-human-photo-row'},undo,apply,clearFace)),
    h('fieldset',{},h('legend',{text:'Photo-to-Outfit artwork'}),
      h('label',{},'Garment ',garment),fileControl('art','Artwork image'),clearArt),
    status);
  function updateConsent(){
    for(const control of controls)control.disabled=!consent.checked;
    if(!consent.checked){
      eraseSources();revisions.art++;publishFace(null);publishArt(null);
      say('Photo tools are off and previews have been cleared.');
    }else {draw();say('Ready for your own photos or artwork.');}
  }
  consent.addEventListener('change',updateConsent);
  host.append(panel);updateConsent();
  return {
    dispose(){
      if(disposed)return;
      disposed=true;consent.checked=false;updateConsent();panel.remove();
    },
  };
}
