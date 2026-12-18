import { LIVERY_PATTERNS, normalizeVehicleLivery } from '../vehicle-livery.js';
import './livery-panel.css';

export function renderLiveryPanel(vehicle,{available=false,notice=''}={},apply) {
  const add=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el;};
  const svg=(tag,attrs={})=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
    return el;
  };
  const section=add('details'); section.className='w-phone-card w-livery'; section.open=Boolean(notice);
  section.append(add('summary','Livery & Wrap Designer'));
  const controls=add('div');controls.className='w-livery-fields';section.append(controls);
  const draft=normalizeVehicleLivery(vehicle.livery)||{pattern:'duo-stripe',
    primary:/^#[\da-f]{6}$/i.test(vehicle.paint)?vehicle.paint:'#28476a',accent:'#eab760',number:8};
  const field=(name,input)=>{
    const label=add('label',name);label.append(input);controls.append(label);
  };
  const choices=(label,options,key,swatches=false)=>{
    const group=add('div');group.className='w-livery-choices';
    group.setAttribute('role','group');group.setAttribute('aria-label',label);
    group.append(add('strong',label));
    const buttons=options.map(([id,name])=>{
      const option=add('button',swatches?'':name);option.type='button';
      option.setAttribute('aria-label',name);
      if(swatches){option.className='w-livery-swatch';option.style.backgroundColor=id;}
      option.addEventListener('click',()=>{draft[key]=id;draw();});
      group.append(option);return [id,option];
    });
    controls.append(group);
    return ()=>buttons.forEach(([id,option])=>option.setAttribute('aria-pressed',String(draft[key]===id)));
  };
  const pattern=choices('Wrap pattern',Object.entries(LIVERY_PATTERNS),'pattern');
  const colors=['primary','accent'].map(key=>{
    const palette=['#28476a','#eab760','#e6e2d6','#141922','#c63a4e','#56877e','#8c72d8','#e9813d'];
    const names=['Carolina blue','Champagne gold','Bone','Midnight black','Track red','Meridian teal','Orchid','Signal orange'];
    const options=palette.includes(draft[key])?palette:[...palette,draft[key]];
    return choices(key==='primary'?'Primary color':'Accent color',options.map((hex,i)=>[hex,names[i]||'Previously saved '+hex]),key,true);
  });
  const number=add('input');number.type='number';number.min='0';number.max='99';number.step='1';number.value=String(draft.number);
  field('Race number',number);
  const digits=add('div');digits.className='w-livery-digits';controls.append(digits);
  for(const [delta,name] of [[-10,'−10'],[-1,'−1'],[1,'+1'],[10,'+10']]){
    const step=add('button',name);step.type='button';
    step.setAttribute('aria-label',delta<0?'Subtract '+(-delta)+' from race number':'Add '+delta+' to race number');
    step.addEventListener('click',()=>{
      draft.number=Math.min(99,Math.max(0,(Number.isFinite(draft.number)?draft.number:0)+delta));
      number.value=String(draft.number);draw();
    });
    digits.append(step);
  }
  const preview=svg('svg',{viewBox:'0 0 240 94',role:'img','aria-label':'Top-down wrap color and pattern preview'});
  const body=svg('path',{d:'M58 24 L80 16 H181 Q208 16 218 27 L226 48 V62 Q221 76 203 76 H62 L33 68 22 61 V34 Z',stroke:'#fff8','stroke-width':2});
  const art=svg('g',{});
  preview.append(body,art);
  section.append(preview);
  const status=add('p',notice||(!available?'Finish the current drive or mission to apply a wrap.':'Preview colors and patterns. Applying a wrap does not change your cash.'));
  status.setAttribute('role','status');section.append(status);
  const actions=add('div');actions.className='w-phone-actions';section.append(actions);
  const install=add('button','Apply wrap'),remove=add('button','Remove wrap');
  for(const button of [install,remove]){button.type='button';button.className='w-btn';actions.append(button);}
  remove.disabled=!available||!vehicle.livery;
  function draw(){
    pattern();colors.forEach(refresh=>refresh());
    const candidate=normalizeVehicleLivery(draft);
    install.disabled=!available||!candidate;
    body.setAttribute('fill',draft.primary);
    art.replaceChildren();
    const accent=draft.accent;
    const rect=(x,y,width,height)=>svg('rect',{x,y,width,height,fill:accent,rx:2});
    if(draft.pattern==='duo-stripe')art.append(rect(27,41,191,5),rect(27,51,191,5));
    if(draft.pattern==='two-tone')art.append(svg('path',{d:'M33 62 H223 Q219 72 201 73 H64 L34 66 Z',fill:accent}));
    if(draft.pattern==='sweep')art.append(svg('path',{d:'M34 61 L176 24 H208 L65 68 H38 Z',fill:accent}));
    if(draft.pattern==='numbered'){
      const badge=svg('text',{x:122,y:56,'text-anchor':'middle','font-size':29,'font-weight':800,fill:accent});
      badge.textContent=candidate?String(candidate.number).padStart(2,'0'):'—';art.append(badge);
    }
  }
  number.addEventListener('input',()=>{draft.number=number.valueAsNumber;draw();});
  install.addEventListener('click',()=>{const value=normalizeVehicleLivery(draft);if(value&&available)apply(value);});
  remove.addEventListener('click',()=>{if(available&&vehicle.livery)apply(null);});
  draw();return section;
}
