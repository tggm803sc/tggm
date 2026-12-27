import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';
import { mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { CHESTER_BUS_STOPS } from './chester-bus-service.js';

export function mountChesterBus(root, offset, low = false, levelAt = () => 0, hudMount = null, requestStop = null, service = null) {
  const bus = new Group(), shell = new Group();
  const name = service?.label || 'Chester Local';
  bus.name = (service?.id || 'chester-local')+'-bus';
  root.add(bus); bus.add(shell);
  const materials = new Set(), geometries = new Set();
  const mat = (color, props = {}) => {
    const m = new MeshStandardMaterial({ color, roughness: .65, ...props });
    materials.add(m); return m;
  };
  const box = (parent, material, w,h,d,x,y,z) => {
    const geometry = new BoxGeometry(w,h,d); geometries.add(geometry);
    const mesh = new Mesh(geometry, material); mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  };
  const teal = mat(0x176767), chrome = mat(0x9ab0b8, { metalness:.45 });
  const cream = mat(0xd4d5c7), black = mat(0x181e24), seats = mat(0x3b616d);
  const lit = mat(0xffefca, { emissive:0xffd89f, emissiveIntensity:.8 });
  const glass = new MeshBasicMaterial({ color:0x9dc6dc, transparent:true, depthWrite:false, opacity:.12 });
  materials.add(glass);
  const red = mat(0x901b20, { emissive:0xff2226, emissiveIntensity:.48 });
  box(shell, black, 2.16,.25,6.3,0,.48,0);
  box(shell, cream, 2.22,.18,6.24,0,2.93,0);
  box(shell, teal, 2.14,.11,6.24,0,2.79,0);
  box(shell, black, 1.17,.34,.63,-.45,1.12,2.48);
  box(shell, lit, .24,.045,.045,-.52,1.32,2.28);
  box(shell, black, .1,.1,4.9,0,2.68,-.08);
  box(shell, lit, .06,.05,4.4,0,2.62,-.08);
  for (const side of [-1,1]) {
    const x = side*1.065;
    box(shell, teal, .12,.93,side===1?4.85:6.1,x,1.0,side===1?-.64:0);
    for (const z of [-3,-1.97,-.72,.52,1.65,3]) box(shell, cream,.10,1.35,.11,x,2.1,z);
    if (!low) box(shell, glass,.015,1.17,side===1?4.60:6,x,2.14,side===1?-.65:0);
    box(shell, chrome,.06,.055,4.35,x*.88,2.52,-.30);
    for (const z of [-2.18,-1.28,-.38,.52]) {
      box(shell, seats,.65,.15,.55,side*.61,1.04,z);
      box(shell, seats,.65,.63,.10,side*.61,1.40,z-.27);
      box(shell, black,.44,.42,.42,side*.61,.78,z);
      if (!low) box(shell, chrome,.065,.46,.32,side*.31,1.21,z);
    }
  }
  box(shell,seats,.56,.15,.53,-.60,1.07,1.88);
  box(shell,seats,.56,.62,.10,-.60,1.46,1.63);
  if (!low) {
    box(shell,glass,2.03,1.29,.018,0,2.1,3.04);
    box(shell,glass,2.04,1.17,.018,0,2.1,-3.04);
  }
  for (const z of [-3.06,3.06]) {
    box(shell,teal,2.18,.95,.12,0,1.02,z);
    for (const sign of [-1,1]) box(shell,z>0?lit:red,.30,.20,.05,sign*.84,.75,z*1.025);
  }
  const label = typeof document === 'undefined' ? mat(0x102423) : readableSignMaterial(name.toUpperCase(), {
    width:512,height:80,bg:'#0a2021',fg:'#fce594',
  });
  materials.add(label);
  box(shell,label,1.73,.23,.025,0,2.66,3.07);
  const door = new Group(); bus.add(door); door.position.set(1.12,0,2.66);
  box(door,teal,.09,.87,1.04,0,1.03,-.49);
  box(door,cream,.08,1.35,.055,0,2.12,-.98);
  if (!low) box(door,glass,.018,1.25,.90,0,2.10,-.49);
  const wheelGeom = new CylinderGeometry(.43,.43,.23,low?10:16);
  wheelGeom.rotateZ(Math.PI/2); geometries.add(wheelGeom);
  const wheels = [];
  for (const x of [-.99,.99]) for (const z of [-1.91,1.94]) {
    const tire = new Mesh(wheelGeom,black); tire.position.set(x,.43,z);
    const hub = box(tire,chrome,.035,.24,.24,Math.sign(x)*.12,0,0);
    hub.name = 'hub';
    wheels.push(tire); bus.add(tire);
  }
  // The station-side accessible door opens only at the west-facing transfer curb.
  const transferDoor=door.clone(true);transferDoor.position.x=-1.12;transferDoor.scale.x=-1;bus.add(transferDoor);
  // Avoid dozens of separate draw calls on phones. The few moving parts
  // (door and wheels) stay separate from the immutable fitted cabin.
  mergeGroupByMaterial(shell);
  const signs = new Group(); root.add(signs);
  for (const stop of service?.stops || CHESTER_BUS_STOPS) {
    const { x, z } = stop.curb, y = levelAt(x, z+offset);
    const markX=stop.id==='springsteen-transfer'?x-.65:x+1.25;
    box(signs, chrome,.08,2.52,.08,markX,y+1.26,z+offset+.24);
    box(signs, teal,.40,.45,.10,markX,y+2.60,z+offset+.24);
    box(signs, lit,.24,.11,.12,markX,y+2.61,z+offset+.24);
  }
  mergeGroupByMaterial(signs);
  const doc = hudMount?.ownerDocument;
  const panel = doc?.createElement('aside');
  let stopLine, requestButton;
  if (panel) {
    panel.hidden = true;
    panel.className = 'w-local-bus-status';
    panel.setAttribute('aria-label',name+' transit controls');
    const label = doc.createElement('span');
    label.className = 'w-local-bus-status__route';
    label.textContent = name;
    stopLine = doc.createElement('span');
    stopLine.className = 'w-local-bus-status__stop';
    stopLine.setAttribute('role','status');
    requestButton = doc.createElement('button');
    requestButton.setAttribute('type','button');
    requestButton.className = 'w-local-bus-status__button';
    requestButton.addEventListener('click',()=>requestStop?.());
    panel.append(label,stopLine,requestButton);
    hudMount.append(panel);
  }
  const eye = new Vector3(), target = new Vector3();
  return {
    sync(state, delta) {
      bus.position.set(state.x, levelAt(state.x,state.z), state.z);
      bus.rotation.y = state.heading;
      const transfer=state.atStop&&state.stop?.id==='springsteen-transfer';
      door.rotation.y += ((state.atStop&&!transfer ? -1.2 : 0) - door.rotation.y) * Math.min(1, delta*12);
      transferDoor.rotation.y += ((transfer ? 1.2 : 0)-transferDoor.rotation.y)*Math.min(1,delta*12);
      for (const wheel of wheels) wheel.rotation.x += (state.speed/.43)*delta;
    },
    status(text, control = '', pending = false) {
      if (!panel) return;
      panel.hidden = !text;
      hudMount.classList.toggle('w-local-bus-cabin-active',Boolean(text));
      if (stopLine.textContent !== text) stopLine.textContent = text;
      if (requestButton.textContent !== control) requestButton.textContent = control;
      requestButton.disabled = pending || !text;
    },
    camera(camera, role, look) {
      const front = role === 'driver';
      eye.set(front?-.60:.64,front?2.04:1.95,front?1.74:-.85);
      target.set(eye.x+Math.sin(look)*7,eye.y-.18,eye.z+Math.cos(look)*7);
      bus.localToWorld(eye); bus.localToWorld(target);
      camera.position.copy(eye); camera.lookAt(target);
    },
    dispose() {
      panel?.remove();
      hudMount?.classList?.remove('w-local-bus-cabin-active');
      for (const group of [bus, signs]) {
        group.traverse(obj => { if (obj.geometry) geometries.add(obj.geometry); });
        group.removeFromParent();
      }
      for (const geometry of geometries) geometry.dispose();
      for (const m of materials) { m.map?.dispose(); m.dispose(); }
    },
  };
}
