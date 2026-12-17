import { h } from '../../ui/dom.js';
import { STANCE_OFFSETS, stanceProfile, stanceDrawing } from './vehicle-stance-profile.js';
import './vehicle-stance.css';

const SVG='http://www.w3.org/2000/svg';
function svg(tag, attrs, ...children) {
  const el=document.createElementNS(SVG,tag);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
  el.append(...children);
  return el;
}

export function createVehicleStanceLab({ paints, onPaint, onClose }) {
  let preset='stock', current=null;
  const car=h('p',{class:'sr-stance-vehicle'});
  const drawing=h('div',{class:'sr-stance-drawing'});
  const specs=h('dl',{class:'sr-stance-specs'});
  const status=h('p',{class:'sr-stance-note',role:'status','aria-live':'polite'});
  const modes=h('div',{class:'sr-stance-modes',role:'group','aria-label':'Schematic ride height'});
  for (const row of STANCE_OFFSETS) modes.append(h('button',{
    class:'sr-inspect-button',type:'button', text:row.label, dataset:{stance:row.id},
    'aria-pressed':String(row.id==='stock'),onclick:()=>{preset=row.id;render();},
  }));
  const finish=h('select',{'aria-label':'Stance Lab paint preview',onchange:e=>onPaint(e.target.value)},
    paints.map(p=>h('option',{value:p.id,text:p.label})));
  const close=h('button',{class:'sr-inspect-button',type:'button',text:'Close Stance Lab',onclick:onClose});
  const panel=h('section',{id:'sr-stance-panel',class:'sr-stance-panel',hidden:true,'aria-label':'Vehicle Stance Lab'},
    h('header',{class:'sr-stance-head'},h('h2',{class:'sr-stance-title',text:'Vehicle Stance Lab'}),close),
    car,drawing,specs,modes,h('label',{class:'sr-stance-finish'},h('span',{text:'Paint preview'}),finish),status,
    h('p',{class:'sr-stance-note',text:'Height changes the diagram only. Paint also previews on the 3D car. Nothing is bought or saved.'}));

  function render() {
    if(panel.hidden||!current)return;
    const p=stanceProfile(current.id,preset);
    car.textContent=current.name;
    finish.value=current.paintId;
    modes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.stance===preset)));
    if(!p){
      drawing.replaceChildren(); specs.replaceChildren(); modes.hidden=true;
      status.textContent='No authored wheel dimensions are available for this vehicle.';
      return;
    }
    modes.hidden=false;
    const g=stanceDrawing(p), points=g.shell.map(([x,y])=>x+','+y).join(' ');
    const ground=svg('line',{x1:8,y1:g.floor,x2:312,y2:g.floor,stroke:'#8591aa','stroke-width':1,'stroke-dasharray':'4 4'});
    const wheels=[g.leftAxle,g.rightAxle].flatMap(cx=>[
      svg('circle',{cx,cy:g.axleY,r:g.wheel,fill:'#141922',stroke:'#afbdd5','stroke-width':1.2}),
      svg('circle',{cx,cy:g.axleY,r:g.wheel*.52,fill:'#34465c',stroke:'#778da9','stroke-width':1.2}),
    ]);
    drawing.replaceChildren(svg('svg',{viewBox:'0 0 320 134',role:'img','aria-label':'Factory-scale wheel layout with schematic body position'},
      ground,svg('polygon',{points,fill:'none',stroke:'#8492aa','stroke-width':1,'stroke-dasharray':'5 3'}),
      svg('polygon',{points,fill:current.color,stroke:'#d9e4f5','stroke-width':1.2,
        transform:'translate(0 '+g.offsetY+')',class:'sr-stance-body'}),...wheels,
      svg('line',{x1:g.leftAxle,y1:124,x2:g.rightAxle,y2:124,stroke:'#d8a850','stroke-width':1.2})));
    specs.replaceChildren(...[['Wheelbase',p.wheelbase],['Tire diameter',p.tire],['Body width',p.width]].map(([label,n])=>
      h('div',{},h('dt',{text:label}),h('dd',{text:n.toLocaleString('en-US')+' mm'}))));
    status.textContent=p.offset===0?'Stock height schematic':(p.offset>0?'+':'')+p.offset+' mm schematic body offset';
  }
  return {panel,
    setVehicle(vehicle){current=vehicle;render();},
    open(){panel.hidden=false;render();close.focus();},
    hide(){panel.hidden=true;},
  };
}
