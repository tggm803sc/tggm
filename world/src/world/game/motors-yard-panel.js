import { h } from '../../ui/dom.js';
import { MOTORS_YARD_NAME, MOTORS_YARD_TUNES, motorsYardView } from '../motors-yard.js';

const money=n=>`$${n.toLocaleString('en-US')}`;
const metric=(value,unit='')=>Number.isFinite(value)?`${value}${unit}`:'—';
const tuneLabel=id=>MOTORS_YARD_TUNES.find(tune=>tune.id===id)?.label||'Factory stock';
const eventLabel=event=>event.kind==='dyno'?'Dyno recorded':event.kind==='repair'?'Full repair':tuneLabel(event.tuneId);

/** Native, modal shop surface. The caller owns proximity, input pause and
 * persistence; the panel only submits the reviewed action to that callback. */
export function openMotorsYard({root,save,vehicleId,onAction,onClose,onCourse}={}){
  const host=root||document.body;
  if(host.querySelector('.w-motors-yard'))return null;
  let currentSave=save;
  let selected=vehicleId;
  let busy=false;
  let closed=false;
  const previousFocus=document.activeElement;
  const closeControl=h('button',{type:'button',class:'w-motors-close',onclick:()=>close(),text:'Close workshop'});
  const status=h('div',{class:'w-motors-status',role:'status','aria-live':'polite',tabindex:'-1',text:'Choose an owned vehicle to work on.'});
  const body=h('div',{class:'w-motors-body'});
  const dialog=h('dialog',{class:'w-motors-yard','aria-labelledby':'w-motors-yard-heading'},
    h('header',{class:'w-motors-head'},
      h('div',{},
        h('span',{class:'w-motors-eyebrow',text:'TGG  /  VEHICLE WORKSHOP'}),
        h('h2',{id:'w-motors-yard-heading',text:MOTORS_YARD_NAME}),
        h('p',{text:'Repair bay · Reversible setup · Dyno bench'})),
      closeControl),
    body,status);
  function finish(){
    if(closed)return;
    closed=true;
    dialog.remove();
    if(previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus();
    onClose?.();
  }
  function close(){
    if(closed)return;
    if(dialog.open&&typeof dialog.close==='function')dialog.close();
    finish();
  }
  dialog.addEventListener('close',finish);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('keyup',event=>event.stopPropagation());
  function refresh({focus=null}={}){
    if(closed)return;
    const view=motorsYardView(currentSave,selected);
    if(!view.vehicleId&&view.vehicles.length){
      selected=view.vehicles[0].id;
      return refresh({focus});
    }
    selected=view.vehicleId;
    const car=view.vehicles.find(row=>row.id===selected);
    const switcher=h('select',{id:'w-motors-vehicle','aria-label':'Owned vehicle',disabled:busy,onchange:event=>{
      selected=event.currentTarget.value;
      status.textContent='Selected vehicle updated.';
      refresh({focus:'vehicle'});
    }},
    ...view.vehicles.map(row=>h('option',{value:row.id,selected:row.id===view.vehicleId,text:row.name})));
    const seenName=car?.plate||'Personal vehicle';
    const reserve=h('div',{class:'w-motors-reserve'},
      car?h('div',{class:'w-motors-identity'},h('label',{for:'w-motors-vehicle',text:'Owned vehicle'}),switcher,h('small',{text:seenName}))
        :h('p',{text:'No owned vehicles are available. Guest and loaner cars cannot use this workshop.'}),
      h('div',{class:'w-motors-total'},h('span',{text:'Available cash'}),h('strong',{text:money(view.cash)})),
      car?h('div',{class:'w-motors-total'},h('span',{text:'Condition'}),h('strong',{text:metric(car.condition,'%')})):null);
    if(!car){body.replaceChildren(reserve);return;}
    const button=(text,action,click,disabled=false,selected=false)=>
      h('button',{type:'button',class:selected?'w-motors-selected':'','data-action':action,disabled:busy||disabled,onclick:click,text});
    const tunes=h('section',{class:'w-motors-card','aria-label':'Calibrations'},
      h('h3',{text:'Calibrations'}),
      h('p',{text:'Buy each setup once for this vehicle. Switch back to stock at any time without a charge.'}),
      h('ul',{class:'w-motors-tunes'},...view.tunes.map(tune=>h('li',{},
        h('div',{},h('strong',{text:tune.label}),h('small',{text:tune.description})),
        button(tune.installed?'Active':tune.cost?`Install · ${money(tune.cost)}`:'Activate',
          `tune-${tune.id}`,()=>submit({kind:'tune',tuneId:tune.id,expectedCost:tune.cost},`tune-${tune.id}`),
          tune.installed||tune.cost>view.cash,tune.installed)))));
    const repairs=h('section',{class:'w-motors-card','aria-label':'Repair and dyno'},
      h('h3',{text:'Repair and dyno'}),
      h('p',{text:'Repair restores the car to 100%. The free bench uses the same driving model as the street; no fuel or session progress is consumed.'}),
      h('div',{class:'w-motors-actions'},
        button(view.repair>0?`Repair · ${money(view.repair)}`:'Full condition','repair',
          ()=>submit({kind:'repair',expectedCost:view.repair},'repair'),!(view.repair>0)||view.repair>view.cash),
        button('Run dyno','dyno',()=>submit({kind:'dyno'},'dyno'),!view.dynoAvailable)),
      renderReport(view.build?.lastDyno));
    const journal=h('section',{class:'w-motors-card w-motors-journal','aria-label':'Workshop journal'},
      h('h3',{text:'Workshop journal'}),
      view.history.length?h('ol',{},...view.history.slice(0,6).map(event=>h('li',{},
        h('span',{text:eventLabel(event)}),
        h('strong',{text:event.cost?`−${money(event.cost)}`:'No charge'})))):
        h('p',{text:'No services recorded for this vehicle.'}));
    const courses=onCourse?h('section',{class:'w-motors-card','aria-label':'Workshop courses'},
      h('h3',{text:'Put it on the ground'}),
      h('div',{class:'w-motors-actions'},
        button('Drift pad','drift-pad',()=>onCourse('drift-pad',selected)),
        button('Test loop','test-loop',()=>onCourse('test-loop',selected)))):null;
    body.replaceChildren(reserve,h('div',{class:'w-motors-grid'},tunes,repairs),courses||h('span',{hidden:true}),journal);
    if(focus==='vehicle'){switcher.focus();return;}
    if(focus){
      const control=Array.from(body.querySelectorAll('button[data-action]')).find(node=>node.dataset.action===focus&&!node.disabled);
      (control||status).focus({preventScroll:true});
    }
  }
  async function submit(request,focus){
    if(busy||closed||!selected)return;
    busy=true;
    const vehicleId=selected;
    refresh();
    try{
      const result=await onAction?.({...request,vehicleId});
      if(closed)return;
      if(result?.ok&&result.save){
        currentSave=result.save;
        status.textContent=result.line||'Service complete.';
      }else status.textContent=result?.reason||'Workshop did not apply the change.';
    }catch{
      if(!closed)status.textContent='Workshop service could not be completed.';
    }finally{
      busy=false;
      if(!closed)refresh({focus});
    }
  }
  refresh();
  host.append(dialog);
  try{
    if(typeof dialog.showModal==='function')dialog.showModal();
    else dialog.setAttribute('open','');
    closeControl.focus();
  }catch{
    if(!dialog.open)dialog.setAttribute('open','');
  }
  return {element:dialog,close,update(nextSave){if(!closed){currentSave=nextSave;refresh();}}};
}
function renderReport(report){
  if(!report)return h('p',{class:'w-motors-no-report',text:'Run the bench to measure factory and current calibration side by side.'});
  const rows=[
    ['0–30 mph','launchSeconds',' s'],
    ['30–0 braking distance','stopMetres',' m'],
    ['Turn test (initial 20 mph)','turnDegrees','°'],
    ['Top speed in bench sweep','topMph',' mph'],
  ];
  return h('div',{class:'w-motors-report'},
    h('table',{'aria-label':'Dyno report'},
      h('caption',{text:`Bench result · ${tuneLabel(report.tuneId)} · ${report.condition}% condition`}),
      h('thead',{},h('tr',{},h('th',{scope:'col',text:'Measurement'}),h('th',{scope:'col',text:'Factory'}),h('th',{scope:'col',text:'Current'}))),
      h('tbody',{},...rows.map(([label,key,unit])=>h('tr',{},
        h('th',{scope:'row',text:label}),h('td',{text:metric(report.factory[key],unit)}),h('td',{text:metric(report.configured[key],unit)}))))));
}
