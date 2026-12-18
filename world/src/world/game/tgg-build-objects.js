import * as THREE from 'three';

/** Model-space generators for catalog pieces. Bounds are authored against
 * each full footprint, so models and rotated colliders use the same units.
 * Material inputs are owned by the caller; every newly generated material is
 * local to this object. Forward (seat/doors) is +Z. */
export function createTggCatalogVisual(def, materials = {}) {
  if (!known.has(def?.shape)) return null;
  const { w, d, h } = def;
  const model = new THREE.Group();
  model.name = def.shape;
  const mat = (color, roughness = .75, metalness = 0, props = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...props });
  const surface = materials.wood || mat(def.color, .61);
  const fabric = materials.fabric || mat(def.color, .82);
  const linen = materials.linen || mat(0xe3ded3, .94);
  const feet = materials.legs || mat(0x292e35, .56, .29);
  const dark = mat(0x1b2532, .7);
  const silver = mat(0x99a7ae, .31, .69);
  const copper = mat(0xb38d50, .30, .55);
  const glass = mat(0x89c3c9, .13, .13, { transparent: true, opacity: .35, depthWrite: false });
  const bright = mat(0x6bb8cf, .35, .10, { emissive: 0x25788a, emissiveIntensity: .6 });
  const leaf = mat(0x416c4b, .79);
  const tea = mat(0xd6a663, .76);
  const make = (geo, finish, x, y, z) => {
    const mesh = new THREE.Mesh(geo, finish);
    mesh.position.set(x * w, y * h, z * d);
    mesh.castShadow = !finish.transparent;
    mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  };
  const box = (a, b, c, x, y, z, m = surface) =>
    make(new THREE.BoxGeometry(w*a,h*b,d*c),m,x,y,z);
  const disc = (a, b, c, x, y, z, m, segments=18) => {
    const mesh = make(new THREE.CylinderGeometry(1,1,1,segments), m, x,y,z);
    mesh.scale.set(w*a,h*b,d*c);
    return mesh;
  };
  // A disk parallel with a vertical appliance/television front.
  const face = (a, b, c, x, y, z, m) => {
    const mesh = make(new THREE.CylinderGeometry(1,1,1,20), m,x,y,z);
    mesh.scale.set(w*a,d*c,h*b);
    mesh.rotation.x = Math.PI/2;
    return mesh;
  };
  const orb = (a,b,c,x,y,z,m) => {
    const mesh = make(new THREE.SphereGeometry(1,12,8),m,x,y,z);
    mesh.scale.set(a*w,b*h,c*d);
    return mesh;
  };
  const rail = (a,b,r,m) => {
    const p = new THREE.Vector3(a[0]*w,a[1]*h,a[2]*d), q = new THREE.Vector3(b[0]*w,b[1]*h,b[2]*d);
    const v = q.clone().sub(p);
    const mid = p.lerp(q,.5);
    const mesh = make(new THREE.CylinderGeometry(r,r,v.length(),8),m,mid.x/w,mid.y/h,mid.z/d);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
    return mesh;
  };
  const legs = (top, x=.39, z=.34, thick=.085, m=feet) => {
    for (const vx of [-x,x]) for (const vz of [-z,z]) box(thick,top,thick,vx,top/2,vz,m);
  };
  const surfaceStand = (y=.83) => {
    legs(y,.35,.35,.105);
    box(.94,.09,.89,0,y,0,surface);
    box(.79,.042,.73,0,.25,0,surface);
  };
  const rounded = (a,b,c,x,y,z,m) => orb(a/2,b/2,c/2,x,y,z,m);
  const key = def.shape.slice(4);
  switch (key) {
    case 'sectional':
    case 'recliner': {
      const s = def.seatY / h, sectional = key === 'sectional';
      legs(.14,.39,.4,.07);
      box(.95,s-.17,sectional?.59:.86,0,s/2+.03,sectional?-.19:0,fabric);
      box(.94,.25,.13,0,.85,-.416,fabric);
      for (const x of sectional ? [-.24,.22] : [0]) {
        // Low-radius cushion and defined upholstery seam.
        box(sectional?.43:.67,.15,.55,x,s-.084,-.10,fabric);
        rail([x-.15,s-.008,.17],[x+.15,s-.008,.17],.004,linen);
        rounded(sectional?.40:.66,.26,.20,x,.81,-.31,fabric);
      }
      for (const x of [-.425,.425]) rounded(.15,.22,.78,x,s+.04,-.038,fabric);
      if (sectional) {
        box(.47,s-.13,.53,-.238,s/2-.015,.23,fabric);
        box(.46,.15,.57,-.238,s-.075,.191,fabric);
        rounded(.24,.20,.22,.23,.70,-.26,linen);
      } else {
        face(.053,.045,.022,.42,.26,.21,copper);
        box(.61,.078,.14,0,.25,.37,fabric);
      }
      break;
    }
    case 'bed': {
      legs(.14);
      box(.97,.16,.95,0,.17,0);
      box(.98,.81,.075,0,.572,-.45);
      box(.83,.47,.023,0,.62,-.405,fabric);
      box(.93,.15,.86,0,.329,.037,linen);
      box(.89,.052,.62,0,.42,.14,fabric);
      box(.89,.068,.075,0,.44,-.14,tea);
      rounded(.60,.105,.17,0,.43,-.294,linen);
      break;
    }
    case 'dining-chair':
    case 'patio-chair': {
      const s=def.seatY/h, patio=key==='patio-chair';
      legs(s-.075,.38,.37,.072);
      box(.91,.065,.89,0,s-.033,0,surface);
      for (const x of [-.412,.412]) box(.081,1-s,.10,x,(1+s)/2,-.37,surface);
      box(.89,.091,.11,0,.95,-.37,surface);
      for(let i=-2;i<=2;i++) {
        if(patio) box(.68,.087,.075,0,.63+(i+2)*.063,-.356,surface);
        else rail([i*.145,s,-.37],[i*.147,.92,-.365],.015,surface);
      }
      if(patio)for(const x of [-.41,.41]) box(.13,.065,.70,x,.72,-.04,feet);
      break;
    }
    case 'coffee-table':
    case 'dining-table': {
      const coffee = key === 'coffee-table';
      legs(.86,.33,.33,.095);
      if (coffee) {
        disc(.494,.12,.482,0,.94,0,surface,30);
        disc(.33,.038,.32,0,.40,0,feet,20);
      } else {
        box(.98,.086,.96,0,.954,0);
        for (const x of [-.30,.30]) box(.018,.012,.90,x,.982,0,feet);
        box(.69,.14,.70,0,.85,0,feet);
      }
      break;
    }
    case 'counter':
    case 'island':
    case 'desk': {
      const desk = key === 'desk', island = key === 'island';
      box(.99,.064,.986,0,.966,0,island?linen:surface);
      if (desk) {
        for (const x of [-.43,.43]) box(.091,.928,.78,x,.464,0,feet);
        box(.81,.21,.09,0,.58,-.35,surface);
        box(.26,.27,.64,.282,.77,.05,surface);
        box(.19,.02,.024,.282,.805,.39,silver);
        break;
      }
      box(island?.76:.96,.85,.84,0,.49,-.018,surface);
      box(.79,.074,.76,0,.04,-.03,feet);
      for (const x of [-.23,.23]) {
        box(.42,.58,.035,x,.40,.428,surface);
        box(.42,.16,.035,x,.805,.43,surface);
        box(.22,.028,.046,x,.82,.468,silver);
        box(.20,.025,.041,x,.60,.466,silver);
      }
      if(island) box(.67,.052,.52,0,.40,-.08,linen);
      break;
    }
    case 'shelves': {
      for (const x of [-.45,.45]) box(.067,.98,.91,x,.49,0);
      box(.88,.94,.08,0,.49,-.401,feet);
      for(const y of [.07,.28,.51,.74,.969]) box(.95,.051,.90,0,y,0);
      for(let i=0;i<5;i++) box(.083,.125+i%2*.04,.37,-.35+i*.103,.58+i%2*.02,.05,i%2?fabric:linen);
      disc(.16,.105,.26,.23,.355,.03,tea);
      break;
    }
    case 'console':
    case 'pads': {
      const main = key==='console';
      surfaceStand(.81);
      box(.94,.107,.88,0,.936,0,dark);
      box(.73,.009,.23,0,.991,-.22,feet);
      const n=main?8:4;
      for(let i=0;i<n;i++){
        const x=-.36+i*.72/(n-1);
        if(main) {
          box(.010,.009,.35,x,.991,.04,silver);
          box(.064,.011,.043,x,.994,.13-(i%3)*.076,linen);
          disc(.016,.016,.024,x,.992,-.23,i%3===1?tea:bright,10);
        } else for(const z of [-.13,.03,.19,.35]) {
          box(.125,.016,.105,x,.991,z,i%2===0?tea:fabric);
        }
      }
      break;
    }
    case 'booth': {
      box(.95,.041,.94,0,.022,0,feet);
      for (const x of [-.437,.437]) {
        box(.066,.968,.87,x,.504,-.04,surface);
        for(const t of [-.31,-.17,-.03,.11,.25]) box(.065,.68,.06,x*.904,.56,t,fabric);
      }
      box(.84,.968,.072,0,.504,-.435,surface);
      rail([.033,.045,.03],[.033,.65,.03],.013,silver);
      rail([.033,.63,.03],[.033,.674,-.07],.024,feet);
      rounded(.065,.045,.075,.033,.685,-.07,silver);
      break;
    }
    case 'turntable': {
      surfaceStand(.84);
      box(.89,.088,.86,0,.932,0,surface);
      disc(.255,.018,.35,-.125,.983,-.04,dark,32);
      disc(.096,.02,.13,-.125,.984,-.04,tea,20);
      rail([.26,.97,-.30],[.27,.987,-.05],.008,silver);
      rail([.27,.987,-.05],[.04,.986,.125],.007,silver);
      box(.13,.013,.075,.25,.987,.23,feet);
      box(.058,.009,.019,.25,.997,.23,bright).name='build-power-indicator';
      break;
    }
    case 'spectrum-fiber-router': {
      // A small router and ONT on a floor stand; nothing rests on another purchase.
      legs(.68,.31,.32,.10);
      box(.94,.07,.91,0,.71,0,feet);
      box(.67,.095,.64,0,.78,-.07,dark);
      box(.82,.094,.66,0,.876,.01);
      box(.77,.025,.034,0,.897,.35,silver);
      for (const x of [-.33,.33]) rail([x,.89,-.24],[x*1.16,.975,-.28],.008,dark);
      for (let i=0;i<4;i++) {
        const led=mat(0x194462,.30,0,{emissive:0x168fff,emissiveIntensity:0});
        const dot=box(.055,.018,.024,-.22+i*.146,.869,.353,led);
        dot.name='build-power-indicator';
      }
      break;
    }
    case 'speakers': {
      for (const x of [-.272,.272]) {
        box(.432,.97,.94,x,.485,0,surface);
        box(.393,.91,.041,x,.49,.472,feet);
        face(.155,.168,.027,x,.31,.477,silver);
        face(.132,.145,.029,x,.31,.479,dark);
        face(.063,.071,.03,x,.31,.481,fabric).name='build-speaker-cone';
        box(.037,.015,.012,x,.891,.483,bright).name='build-power-indicator';
        face(.089,.092,.034,x,.724,.47,silver);
        face(.061,.062,.029,x,.724,.481,dark);
      }
      break;
    }
    case 'fridge':
    case 'stove':
    case 'microwave': {
      if(key==='microwave')surfaceStand(.63);
      const fridge=key==='fridge', stove=key==='stove';
      const b = key==='microwave' ? .654 : .055, top=fridge?.995:stove?.879:.978;
      box(.974,top-b,.901,0,(top+b)/2,-.048,surface);
      if(fridge){
        for(const [center,height] of [[.326,.533],[.786,.347]]){
          box(.919,height,.078,0,center,.439,silver);
          box(.037,height*.63,.059,-.29,center,.469,feet);
        }
      } else {
        const y=stove?.436:.81, height=stove?.50:.244;
        box(.884,height,.057,0,y,.434,feet);
        box(.70,height*.70,.021,stove?0:-.08,y,.467,dark);
        box(.46,.028,.041,stove?0:-.08,y+height*.39,.475,silver);
        for(let i=0;i<4;i++) {
          if(stove) face(.043,.029,.032,-.32+i*.21,.765,.444,silver);
          else face(.029,.015,.027,.348,.714+i*.047,.457,i===3?bright:silver);
        }
        if(stove){
          box(.96,.066,.92,0,.895,-.02,feet);
          for(const x of [-.27,.27])for(const z of [-.27,.27]){
            disc(.138,.034,.158,x,.944,z,dark,16);
            disc(.100,.037,.118,x,.946,z,silver,16);
            disc(.074,.040,.088,x,.949,z,dark,16);
          }
        }
      }
      break;
    }
    case 'sink': {
      box(.91,.70,.86,0,.35,0,surface);
      box(.42,.59,.03,-.227,.33,.44,surface);
      box(.42,.59,.03,.227,.33,.44,surface);
      box(.90,.039,.92,0,.719,0,linen);
      disc(.32,.07,.33,0,.755,.02,silver);
      disc(.265,.072,.272,0,.76,.02,dark);
      rail([0,.742,-.38],[0,.92,-.38],.013,silver);
      rail([0,.92,-.38],[0,.92,-.14],.012,silver);
      break;
    }
    case 'shower': {
      box(.98,.061,.98,0,.032,0,linen);
      for(const x of [-.45,.45]) box(.044,.922,.94,x,.523,0,glass);
      box(.90,.922,.045,0,.523,-.46,glass);
      for(const x of [-.464,.464])for(const z of [-.464,.464])box(.028,.957,.028,x,.517,z,silver);
      box(.96,.030,.03,0,.966,.464,silver);
      box(.96,.030,.03,0,.966,-.464,silver);
      rail([-.39,.35,-.38],[-.39,.85,-.38],.012,silver);
      rail([-.39,.85,-.38],[-.24,.85,-.22],.011,silver);
      disc(.102,.020,.114,-.20,.838,-.18,silver,16);
      break;
    }
    case 'toilet': {
      rounded(.61,.63,.55,0,.325,.12,linen);
      box(.79,.43,.31,0,.782,-.326,linen);
      box(.071,.04,.05,.28,.93,-.17,silver);
      disc(.41,.063,.314,0,.574,.128,linen);
      disc(.29,.065,.212,0,.579,.128,dark);
      disc(.23,.066,.166,0,.58,.128,glass);
      break;
    }
    case 'plaque':
    case 'neon': {
      box(.92,.075,.86,0,.04,0,feet);
      box(.145,.69,.13,0,.37,-.15,feet);
      box(.96,.57,.13,0,.697,0,surface);
      box(.88,.50,.06,0,.697,.066,dark);
      if(key==='plaque'){
        face(.306,.17,.028,0,.72,.106,copper);
        for(const r of [.257,.213,.166])face(r,r*.55,.032,0,.72,.112,tea);
        face(.08,.052,.038,0,.72,.124,linen);
        box(.34,.044,.045,0,.49,.125,copper);
      }else {
        const peaks=[-.38,-.30,-.24,-.18,-.09,.05,.11,.16,.225,.32,.39];
        const levels=[.69,.69,.75,.61,.784,.56,.79,.64,.735,.69,.69];
        for(let i=1;i<peaks.length;i++)rail([peaks[i-1],levels[i-1],.126],[peaks[i],levels[i],.126],.009,bright).name='build-power-display';
      }
      break;
    }
    case 'fan': {
      disc(.26,.06,.26,0,.035,0,feet);
      rail([0,.05,0],[0,.972,0],.031,feet);
      disc(.135,.048,.135,0,.93,0,silver);
      const rotor=new THREE.Group();
      rotor.name='build-power-rotor';model.add(rotor);
      for(let i=0;i<5;i++){
        const a=i*2*Math.PI/5;
        const blade = box(.14,.021,.32,Math.sin(a)*.285,.932,Math.cos(a)*.285,surface);
        blade.rotation.y=a;rotor.add(blade);
      }
      rounded(.18,.060,.18,0,.912,0,linen);
      rounded(.08,.017,.08,0,.885,0,bright).name='build-power-indicator';
      break;
    }
    case 'plant': {
      const pot=make(new THREE.CylinderGeometry(w*.32,w*.24,h*.27,18),surface,0,.135,0);
      pot.name='ceramic-planter';
      disc(.284,.025,.284,0,.265,0,dark);
      for(let i=0;i<9;i++){
        const a=i*2.39996;
        const y=.44+i*.055;
        const x=.25*Math.sin(a), z=.247*Math.cos(a);
        rail([0,.256,0],[x*.85,y,z*.85],.008,leaf);
        const l=orb(.188,.056,.108,x,y,z,leaf);
        l.rotation.y=a;l.rotation.z=x*1.72;
      }
      break;
    }
    case 'curtains':
    case 'door':
    case 'window': {
      const curtains=key==='curtains', window=key==='window';
      for(const x of [-.448,.448]) {
        box(.079,.963,.117,x,.497,0,feet);
        box(.10,.041,.92,x,.021,0,feet);
      }
      box(.956,.06,.15,0,.965,0,surface);
      if(curtains) {
        rail([-.45,.905,0],[.45,.905,0],.017,copper);
        for(const side of [-1,1])for(let i=0;i<6;i++){
          const x=side*(.16+i*.048);
          box(.056,.824-(i%2)*.017,.175,x,.471,(i%2)*.136,fabric);
        }
      } else if(window) {
        for(const y of [.29,.60,.92]) box(.87,.036,.154,0,y,0,surface);
        box(.047,.628,.143,0,.603,0,surface);
        for(const x of [-.214,.214])box(.402,.594,.053,x,.605,0,glass);
      } else {
        box(.83,.886,.145,0,.479,0,surface);
        for(const y of [.296,.677])for(const x of [-.203,.203]) {
          box(.318,.29,.062,x,y,.05,feet);
          box(.29,.254,.036,x,y,.086,surface);
        }
        rounded(.075,.037,.103,.333,.494,.117,copper);
      }
      break;
    }
  }
  return model;
}

const known = new Set([
  'sectional','recliner','bed','dining-chair','patio-chair','coffee-table','dining-table','counter',
  'island','desk','shelves','console','pads','booth','turntable','speakers','fridge','stove','microwave',
  'sink','shower','toilet','plaque','neon','fan','plant','curtains','door','window','spectrum-fiber-router',
].map(x=>'tgg-'+x));
