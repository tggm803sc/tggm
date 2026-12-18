import { PRO_FINISHES, PRO_GEARS, PRO_NITROUS, PRO_SPRINGS, STOCK_PRO_TUNE,
  engineSwapOptions, maxTurboPSI, normalizeProTune, proDynoSweep } from '../pro-tuning.js';
import './pro-dyno-panel.css';

export function renderProDyno(vehicle,{available=false,reason='',note=''}={},apply) {
  const stock=proDynoSweep(vehicle.id,STOCK_PRO_TUNE);
  if(!stock)return null;
  const h=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el;};
  const section=h('details');
  section.className='w-phone-card w-pro-dyno';
  section.open=!!note;
  section.append(h('summary','TGG Motors Yard · Dyno & engine swaps'));
  const form=h('div'); form.className='w-pro-dyno-form';
  section.append(form);
  const hint=h('p',reason || 'Tune at the Yard. Saved changes are reversible and apply to the owned car, not story or practice loaners.');
  hint.className='w-phone-sub';form.append(hint);
  if(note){const feedback=h('p',note);feedback.setAttribute('role','status');form.append(feedback);}
  const graphs=h('div');graphs.className='w-pro-reading';form.append(graphs);
  const readings=h('p');readings.setAttribute('role','status');graphs.append(readings);
  const svg=(tag,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
    return node;
  };
  const graph=svg('svg',{viewBox:'0 0 320 118',role:'img','aria-label':'Simulated stock and tuned horsepower and torque curves by engine RPM'});
  graphs.append(graph,h('small','Simulated crank output · amber HP · teal Nm · dashed factory. Blue line shows HP with nitrous engaged. All curves share an RPM scale.'));
  for(const y of [18,43,68,93])graph.append(svg('path',{d:`M 17 ${y} H 307`,stroke:'#535a67','stroke-width':.65}));
  const path=(color,dashed=false)=>{
    const p=svg('path',{fill:'none',stroke:color,'stroke-width':dashed?1:2});
    if(dashed)p.setAttribute('stroke-dasharray','3 3');
    graph.append(p);return p;
  };
  const stockHp=path('#e7ad66',true),stockNm=path('#52c8bd',true),hp=path('#e7ad66'),nm=path('#52c8bd'),nitrous=path('#aab8ff');
  const ticks=svg('text',{x:17,y:110,fill:'#e5e6ed','font-size':9});graph.append(ticks);
  const fields=h('div');fields.className='w-pro-fields';form.append(fields);
  const draft={...normalizeProTune(vehicle.id,vehicle.proTune)};
  const label=(name,field,value)=>{
    const item=h('label',name+' ');item.append(field);
    if(value)item.append(value);
    fields.append(item);
  };
  const range=(field,name,max)=>{
    const input=h('input'); input.type='range';input.min='0';input.max=String(max);input.step='.5';
    input.value=String(draft[field]); input.disabled=max<=0;
    const amount=h('output',input.value);
    input.addEventListener('input',()=>{draft[field]=Number(input.value);amount.textContent=input.value;draw();});
    label(name,input,amount);
    return {input,amount};
  };
  const select=(field,name,options)=>{
    const input=h('select');
    for(const [id,title] of options){const option=h('option',title);option.value=id;input.append(option);}
    input.value=draft[field];
    input.addEventListener('change',()=>{draft[field]=input.value;draw();});
    label(name,input);
  };
  const engines=engineSwapOptions(vehicle.id);
  const engineNote=h('p'); engineNote.className='w-phone-sub'; form.append(engineNote);
  if(engines.length>1)select('engineSwap','Engine package',engines.map(option=>[option.id,option.label]));
  const turbine=maxTurboPSI(vehicle.id,draft);
  form.append(h('small','Keyboard: hold Shift with throttle to boost, or tap Shift while stopped to purge. Touch: use the N₂O button.'));
  const boost=engines.length>1||turbine>0 ? range('boostPsi','Turbo target (PSI)',turbine) : null;
  if(turbine)select('gears','Final drive',Object.keys(PRO_GEARS).map(id=>[id,{stock:'Stock',close:'Close · stronger launch',highway:'Long · more top end'}[id]]));
  select('spring','Suspension',Object.keys(PRO_SPRINGS).map(id=>[id,{stock:'Stock',touring:'Touring · softer / −18 mm',track:'Track · firmer / −32 mm'}[id]]));
  range('rideDrop','Ride height drop (mm)',35);
  range('camber','Negative camber (°)',3);
  if(turbine)select('nitrous','Nitrous kit',Object.entries(PRO_NITROUS).map(([id,shot])=>[id,shot?`${shot.name} · ${shot.seconds.toFixed(1)} s`:'None']));
  select('finish','Paint and lighting',Object.entries(PRO_FINISHES).map(([id,finish])=>[id,finish?.name || 'Original paint finish']));
  const buttons=h('div');buttons.className='w-phone-actions';form.append(buttons);
  const save=h('button','Apply fitment'),reset=h('button','Restore factory fitment');
  for(const button of [save,reset]){button.type='button';button.className='w-btn';button.disabled=!available;buttons.append(button);}
  save.addEventListener('click',()=>apply({...draft}));
  reset.addEventListener('click',()=>apply({...STOCK_PRO_TUNE}));
  function draw(){
    const tune=normalizeProTune(vehicle.id,draft),target=proDynoSweep(vehicle.id,tune);
    if(boost){
      const limit=maxTurboPSI(vehicle.id,tune);
      boost.input.max=String(limit); boost.input.disabled=limit<=0;
      boost.input.value=String(tune.boostPsi); boost.amount.textContent=String(tune.boostPsi);
      draft.boostPsi=tune.boostPsi;
    }
    const engine=engines.find(option=>option.id===tune.engineSwap);
    engineNote.textContent=engine ? engine.description+' Packages are reversible at the Yard.' : '';
    engineNote.hidden=!engineNote.textContent;
    const shot=PRO_NITROUS[tune.nitrous],blown=shot?proDynoSweep(vehicle.id,tune,{nitrous:true}):target;
    const maxHp=Math.max(stock.peakHp,blown.peakHp)*1.12, maxNm=Math.max(stock.peakNm,blown.peakNm)*1.12;
    const maxRpm=Math.max(stock.redline,target.redline);
    ticks.textContent=`800 RPM → ${maxRpm.toLocaleString()} RPM`;
    function plot(path,points,key,max){
      path.setAttribute('d',points.map((p,i)=>`${i?'L':'M'} ${17+(p.rpm-800)*290/(maxRpm-800)} ${93-p[key]/max*75}`).join(' '));
    }
    plot(stockHp,stock.points,'hp',maxHp);plot(stockNm,stock.points,'nm',maxNm);
    plot(hp,target.points,'hp',maxHp);plot(nm,target.points,'nm',maxNm);
    nitrous.setAttribute('visibility',shot?'visible':'hidden');
    plot(nitrous,blown.points,'hp',maxHp);
    const hpPeak=target.points.reduce((peak,p)=>p.hp>peak.hp?p:peak);
    const torquePeak=target.points.reduce((peak,p)=>p.nm>peak.nm?p:peak);
    readings.textContent=`Stock ${stock.peakHp} hp / ${stock.peakNm} Nm · Setup ${target.peakHp} hp @ ${Math.round(hpPeak.rpm).toLocaleString()} RPM / ${target.peakNm} Nm @ ${Math.round(torquePeak.rpm).toLocaleString()} RPM · ${target.peakPsi.toFixed(1)} PSI peak${shot?` · ${blown.peakHp} hp on nitrous`:''}`;
  }
  draw();return section;
}
