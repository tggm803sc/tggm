/** Synthetic actual-renderer proof. Run against a Vite dev server on loopback. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url=new URL('/__qa_human_photo_tools.html',process.argv[2]);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
try{
  const page=await browser.newPage({viewport:{width:1000,height:850}});
  const errors=[], network=[];
  page.on('pageerror',problem=>errors.push(problem.message));
  page.on('console',message=>{if(/WebGLProgram|VALIDATE_STATUS|context lost/i.test(message.text()))errors.push(message.text());});
  await page.route('**/*',route=>{
    const requested=new URL(route.request().url());
    if(requested.href===url.href)return route.fulfill({contentType:'text/html',body:
      '<style>body{background:#101920;display:flex;align-items:start;gap:10px}aside{width:min(55vw,580px)}section{position:sticky;top:0}</style><aside></aside><section></section>'});
    if(requested.origin===url.origin || ['blob:','data:'].includes(requested.protocol))return route.continue();
    network.push(requested.origin);return route.abort();
  });
  await page.goto(url.href);
  await page.evaluate(async()=>{
    const base='/src/world/';
    const {mountHumanPhotoTools}=await import(base+'ui/human-photo-tools.js');
    const {applyHumanPhotoPreview}=await import(base+'avatar/human-photo-materials.js');
    const {buildStudioCharacter}=await import(base+'game/character-2026.js');
    const THREE=await import('/node_modules/.vite/deps/three.js');
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0x151e25);
    const renderer=new THREE.WebGLRenderer();
    renderer.setSize(380,620);
    document.querySelector('section').append(renderer.domElement);
    const camera=new THREE.PerspectiveCamera(34,380/620,.1,10);
    scene.add(new THREE.HemisphereLight(0xffffff,0x899bae,2));
    let actor,handle,face,artwork,original, released=0, rendered=0, oldFace,oldArt;
    const render=()=>{
      const y=artwork?.garment==='sneakers'?.21:face&&!artwork?1.56:1.18;
      camera.position.set(artwork?.garment==='sneakers'?.35:0,y,1.37);camera.lookAt(0,y,0);
      renderer.render(scene,camera);rendered++;
    };
    const build=()=>{
      if(actor)scene.remove(actor);
      const garment=artwork?.garment;
      const top=garment==='hoodie'?'chester-hoodie':garment==='tee'?'808-tee':'original';
      actor=buildStudioCharacter({castOutfit:top==='original'?'male-suit':'male-hoodie',drip:{top}},{detail:'mobile'});
      original=actor.getObjectByName('studio-skull').material;
      scene.add(actor);
    };
    const apply=(rebuild=false)=>{
      handle?.dispose();
      if(rebuild||!actor)build();
      handle=applyHumanPhotoPreview(actor,{face,artwork});
      render();
    };
    const panel=mountHumanPhotoTools(document.querySelector('aside'),{
      onFace(next){ if(!next&&face){oldFace=face.canvas;released++;}face=next;apply(); },
      onArtwork(next){ if(!next&&artwork){oldArt=artwork.canvas;released++;}artwork=next;apply(true); },
    });
    window.photoProof=()=>({
      faceApplied:handle.faceApplied,artworkApplied:handle.artworkApplied,released,rendered,
      materialRestored:actor.getObjectByName('studio-skull').material===original,
      faceReleased:oldFace?.width===0,artReleased:oldArt?.width===0,
      tone:actor.getObjectByName('studio-neck').material.color.getHexString(),
      imageInputs:[...document.querySelectorAll('input[type=file]')].map(x=>x.files.length),
      data:{local:localStorage.length,session:sessionStorage.length},
      dispose:typeof panel.dispose==='function',
    });
    apply();
  });
  await page.getByText('Local Photo Projection & Custom Drip',{exact:true}).click();
  const faceInput=page.getByLabel('Front photo',{exact:true});
  assert.equal(await faceInput.isDisabled(),true);
  await page.getByRole('checkbox').check();
  const synthetic=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=180;c.height=200;
    const x=c.getContext('2d');
    function png(bg,fg,shape){
      x.fillStyle=bg;x.fillRect(0,0,c.width,c.height);x.fillStyle=fg;
      if(shape){x.beginPath();x.arc(90,100,47,0,Math.PI*2);x.fill();}
      else {x.fillRect(38,80,29,16);x.fillRect(112,80,29,16);}
      return c.toDataURL().split(',')[1];
    }
    return {front:png('#aa6249','#302635'),side:png('#b07159','#283144'),art:png('#193e53','#58e3b5',true)};
  });
  const upload=async(label,kind)=>{
    await page.getByLabel(label,{exact:true}).setInputFiles({
      name:`synthetic-${kind}.png`,mimeType:'image/png',buffer:Buffer.from(synthetic[kind],'base64'),
    });
    await page.waitForFunction(()=>!document.querySelector('[role=status]').textContent.includes('Reading'));
  };
  const mark=async(points)=>{
    for(const [x,y] of points){
      await page.getByLabel('Horizontal percentage').fill(String(x));
      await page.getByLabel('Vertical percentage').fill(String(y));
      await page.getByRole('button',{name:'Mark point'}).click();
    }
  };
  const read=()=>page.evaluate(()=>window.photoProof());
  await upload('Front photo','front');
  await mark([[30,42],[70,42],[50,85],[55,62]]);
  await upload('Side photo (optional)','side');
  assert.equal(await page.getByRole('button',{name:'Project onto 3D head'}).isDisabled(),true);
  await mark([[70,42],[30,51],[57,85]]);
  await page.getByRole('button',{name:'Project onto 3D head'}).click();
  let state=await read();
  assert.equal(state.faceApplied,true);
  assert.equal(state.tone,'aa6249');
  assert.deepEqual(state.imageInputs,[0,0,0]);
  assert.equal(await page.locator('.w-human-photo-tools canvas').isHidden(),true);
  await upload('Artwork image','art');
  for(const garment of ['hoodie','tee','jacket','sneakers']){
    await page.getByLabel('Artwork garment').selectOption(garment);
    assert.equal((await read()).artworkApplied,true,garment);
  }
  await page.getByRole('button',{name:'Clear face preview'}).click();
  state=await read();
  assert.equal(state.faceReleased,true);
  assert.equal(state.materialRestored,true);
  await page.getByRole('checkbox').uncheck();
  state=await read();
  assert.equal(state.artReleased,true);
  assert.equal(state.artworkApplied,false);
  assert.equal(state.released,2);
  assert.deepEqual(state.data,{local:0,session:0});
  assert.deepEqual(state.imageInputs,[0,0,0]);
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
  assert.ok(state.rendered>=7);
  console.log('PASS: synthetic front and side in real WebGL; sampled neck tone; tee, hoodie, jacket and sneaker art; clear/dispose; no raw file handles, network or saved records.');
}finally{await browser.close();}
