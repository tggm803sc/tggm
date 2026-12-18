import * as THREE from 'three';

export function createLiveEventBeacon() {
  const material = new THREE.MeshBasicMaterial({
    color:0xffffff, side:THREE.DoubleSide, transparent:true, opacity:.9, depthWrite:false,
  });
  const outer = new THREE.Mesh(new THREE.RingGeometry(.76,.91,32),material);
  const innerMaterial=material.clone();innerMaterial.opacity=.42;
  const inner = new THREE.Mesh(new THREE.RingGeometry(.49,.53,32),innerMaterial);
  outer.rotation.x=inner.rotation.x=-Math.PI/2;
  const base=new THREE.Group();base.name='live-city-pop-up-marker';
  base.add(outer,inner);base.visible=false;
  const kitMat = new THREE.MeshStandardMaterial({ color:0x37472c, roughness:.72 });
  const kit = new THREE.Mesh(new THREE.BoxGeometry(.42,.27,.28),kitMat);
  kit.position.y=.16;
  const handoff=new THREE.Group();handoff.name='live-city-stage-kit';handoff.add(kit);
  const dispose=()=>{hide();outer.geometry.dispose();inner.geometry.dispose();kit.geometry.dispose();
    material.dispose();innerMaterial.dispose();kitMat.dispose();};
  function hide(){base.visible=false;base.removeFromParent();handoff.removeFromParent();}
  function draw({root,view,surface,elapsed,reduce,player}) {
    if(!view||!root||!Number.isFinite(surface?.top)) return hide();
    if(base.parent!==root)root.add(base);
    base.visible=true;
    base.position.set(view.target.x,surface.top+.025,view.target.z);
    base.scale.setScalar(reduce?1:1+.04*Math.sin(elapsed*3.1));
    material.color.setHex(view.color);innerMaterial.color.setHex(view.color);
    outer.visible=true;
    const carry=view.id==='vip-kit'&&view.phase==='playing';
    if(carry&&view.progress>0&&player) {
      if(handoff.parent!==player)player.add(handoff);
      handoff.position.set(-.29,.83,.29);
      handoff.rotation.y=.18;
    } else if(carry) {
      if(handoff.parent!==root)root.add(handoff);
      handoff.position.set(base.position.x,surface.top,base.position.z);
      handoff.rotation.y=0;
    } else handoff.removeFromParent();
  }
  return {draw,hide,dispose};
}

export function createLiveEventOverlay(host,onAction) {
  if(!host?.ownerDocument)return {update(){},destroy(){}};
  const doc=host.ownerDocument;
  const panel=doc.createElement('aside');
  panel.className='w-live-city-event';
  panel.setAttribute('aria-label','Live city pop-up');
  panel.hidden=true;
  const label=doc.createElement('strong'), help=doc.createElement('p'), time=doc.createElement('time');
  const actionRow=doc.createElement('div');
  const primary=doc.createElement('button'), secondary=doc.createElement('button');
  primary.type=secondary.type='button';
  actionRow.append(primary,secondary);
  panel.append(label,help,time,actionRow);
  host.append(panel);
  let action=null, alternate=null;
  primary.addEventListener('click',()=>{if(action&&!primary.disabled)onAction(action);});
  secondary.addEventListener('click',()=>{if(alternate)onAction(alternate);});
  const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  function update(view) {
    panel.hidden=!view?.local;
    if(panel.hidden) {action=alternate=null;return;}
    action=view.primary;alternate=view.phase==='offer'?'decline':'cancel';
    write(label,view.label);
    write(help,view.phase==='offer'&&!view.ready?'Walk onto the marker. '+view.info:view.info);
    write(time,`${view.remaining}s`);
    primary.hidden=!action;
    primary.disabled=!view.ready||view.id==='park-cypher'&&action==='interact'&&!view.cue;
    if(action)write(primary,action==='accept'?'Accept pop-up':view.id==='park-cypher'?'Hit beat':view.id==='camera-pop'?'Jump for take':view.progress===0?'Collect kit':'Hand off kit');
    write(secondary,view.phase==='offer'?'Decline pop-up':'Leave activity');
    panel.dataset.phase=view.phase;
    panel.dataset.event=view.id;
    panel.dataset.cue=view.cue?'on':'off';
  }
  return {update,destroy(){panel.remove();}};
}
