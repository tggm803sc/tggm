import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { chesterRaceCue, chesterRivalPose, raceStarts } from './chester-road-races.js';

const makeGate = (color) => {
  const g=new Group();
  const geom=new BoxGeometry(.17,1.05,.16);
  const material=new MeshBasicMaterial({color,toneMapped:false});
  for(const x of [-3.05,3.05]){
    const cone=new Mesh(geom,material);
    cone.position.set(x,.55,0);
    g.add(cone);
  }
  return g;
};
function placeGate(g,p,heading){
  g.visible=!!p;
  if(!p)return;
  g.position.set(p.x,.07,p.z);
  g.rotation.y=heading;
}

export function mountChesterRaceView(root,z,createElement,container){
  const scene=new Group();
  scene.name='chester-road-race-markers';
  const offers=raceStarts(z);
  for(const start of offers){
    const marker=makeGate('#efbd65');
    marker.name=start.id+'-starting-gate';
    placeGate(marker,start,start.heading);
    scene.add(marker);
  }
  const main=makeGate('#2ce9c3'),alt=makeGate('#d9a6ff');
  main.name='chester-current-race-gate';
  alt.name='chester-shortcut-race-gate';
  main.visible=false;alt.visible=false;
  scene.add(main,alt);
  root.add(scene);
  let rival=null;
  const note=createElement?.('div');
  if(note&&container){
    note.className='w-chester-race-status';
    note.hidden=true;
    note.setAttribute('role','status');
    note.style.cssText='position:absolute;z-index:12;left:clamp(10px,2vw,28px);bottom:clamp(115px,20vh,174px);max-width:min(280px,38vw);color:#fff6d9;background:#111a22e8;border:1px solid #55cdb6;border-radius:12px;padding:7px 10px;font:800 clamp(10px,1vw,13px)/1.3 system-ui;pointer-events:none;white-space:normal';
    container.appendChild(note);
  }
  function removeRival(){
    if(!rival)return;
    rival.removeFromParent();
    const geo=new Set(),materials=new Set();
    rival.traverse(node=>{
      if(node.geometry)geo.add(node.geometry);
      if(node.material)materials.add(node.material);
    });
    geo.forEach(value=>value.dispose());
    materials.forEach(value=>value.dispose());
    rival=null;
  }
  return {
    sync(state,player,night=false,show=true){
      const cue=chesterRaceCue(state);
      if(!cue){
        main.visible=false;alt.visible=false;
        removeRival();
        if(note)note.hidden=true;
        return;
      }
      const pose=chesterRivalPose(state);
      if(!rival&&state.rivalFinished===null){
        rival=buildChesterNpcVehicle({id:'chester-race-rival',color:'#be305f',
          kind:'sedan',halfWidth:.98,halfLength:2.27,height:1.48});
        // Fleet body geometry is private, but trim materials are shared by
        // traffic; detach the race copies before disposing the rival.
        const copies=new Map();
        rival.traverse(node=>{
          if(!node.material||node.name!=='chester-fleet-fixed-trim')return;
          if(!copies.has(node.material))copies.set(node.material,node.material.clone());
          node.material=copies.get(node.material);
          node.castShadow=false;
        });
        scene.add(rival);
      }
      if(state.rivalFinished!==null)removeRival();
      if(rival){
        rival.position.set(pose.x,.061,pose.z);
        rival.rotation.y=pose.heading;
        syncChesterNpcLamps(rival,{night,brake:pose.speed<1,blinkOn:false});
      }
      const headingTo=p=>p ? Math.atan2(p.x-player.x,p.z-player.z) : 0;
      placeGate(main,cue.current,headingTo(cue.current));
      placeGate(alt,cue.alternative,headingTo(cue.alternative));
      if(note){
        const text=cue.countdown>0 ? cue.route+' · '+Math.ceil(cue.countdown) :
          cue.next+'/'+cue.total+' · '+cue.current.label+' · '+Math.ceil(cue.remaining)+'s'+
          (cue.alternative?' · Cadz cut-through':'');
        if(text!==note.textContent)note.textContent=text;
        note.hidden=!show;
      }
    },
    dispose(){
      removeRival();
      note?.remove();
      scene.removeFromParent();
      scene.traverse(node=>{
        node.geometry?.dispose();
        node.material?.dispose();
      });
    },
  };
}
