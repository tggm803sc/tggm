import * as THREE from 'three';

export function makeChesterRouteVisual() {
  const blend = new THREE.MeshBasicMaterial({color:0xffc870,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false});
  const ring = new THREE.Mesh(new THREE.RingGeometry(.62,.77,32),blend);
  ring.name='chester-career-ground-mark';ring.rotation.x=-Math.PI/2;
  const kitMaterial=new THREE.MeshStandardMaterial({color:0x3e4937,roughness:.73});
  const kitGeometry=new THREE.BoxGeometry(.36,.25,.26);
  const kit=new THREE.Mesh(kitGeometry,kitMaterial);kit.name='chester-career-kit';
  // A small clip/post tells the two downtown marks apart from ordinary doors.
  const standGeometry=new THREE.BoxGeometry(.31,.59,.16);
  const standMaterial=new THREE.MeshStandardMaterial({color:0x6a4b33,roughness:.82});
  const stand=new THREE.Mesh(standGeometry,standMaterial);stand.name='chester-career-notice-stand';
  function hide(){ring.removeFromParent();kit.removeFromParent();stand.removeFromParent();}
  function render({view,scene,actor,height,elapsed=0,reduced=false}) {
    if(!scene||!view?.point||!Number.isFinite(height)) {hide();return;}
    const {x,z}=view.point;
    if(ring.parent!==scene)scene.add(ring);
    ring.position.set(x,height+.025,z);
    ring.scale.setScalar(reduced?1:1+.055*Math.sin(elapsed*2.1));
    blend.color.setHex(view.cue?0x9bfdd0:0xffc870);
    if(view.carrying&&actor){
      if(kit.parent!==actor)actor.add(kit);
      kit.position.set(-.31,.78,.22);
      kit.rotation.y=.1;
    } else if(view.id==='collect-kit'){
      if(kit.parent!==scene)scene.add(kit);
      kit.position.set(x,height+.125,z);
      kit.rotation.y=0;
    } else kit.removeFromParent();
    if(view.id==='saluda-board'||view.id==='square-show'){
      if(stand.parent!==scene)scene.add(stand);
      stand.position.set(x+.76,height+.295,z-.55);
    } else stand.removeFromParent();
  }
  function dispose(){
    hide();
    ring.geometry.dispose();blend.dispose();kitGeometry.dispose();kitMaterial.dispose();
    standGeometry.dispose();standMaterial.dispose();
  }
  return {render,hide,dispose};
}

export function makeChesterRoutePanel(host,onUse) {
  if(!host?.ownerDocument)return {render(){},dispose(){}};
  const doc=host.ownerDocument, shell=doc.createElement('aside');
  shell.className='w-chester-route-card';shell.hidden=true;
  shell.setAttribute('aria-label','Chester Local Set');
  const title=doc.createElement('strong'), line=doc.createElement('p'), button=doc.createElement('button');
  button.type='button';
  shell.append(title,line,button);host.append(shell);
  button.addEventListener('click',()=>{if(!button.disabled&&!button.hidden)onUse();});
  const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  return {
    render(view) {
      // Keep only the active optional trail's read-only checkpoint progress
      // visible between markers. Existing proximity gating still controls ACT.
      const trackingTrail=Boolean(view?.id==='state-park-trail'&&view.active);
      shell.hidden=!(view?.nearby||trackingTrail);
      if(shell.hidden)return;
      shell.dataset.stage=view.id;
      shell.dataset.active=view.active?'yes':'no';
      shell.dataset.cue=view.cue?'on':'off';
      write(title,view.title);
      write(line,view.info);
      button.hidden=!view.nearby||!view.action;
      button.disabled=!view.nearby||!view.ready||(view.action==='Hit cue'&&!view.cue);
      if(view.action)write(button, view.action);
    },
    dispose(){shell.remove();},
  };
}
