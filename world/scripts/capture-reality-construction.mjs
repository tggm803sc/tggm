import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Geometry review only. Inspection lights/cameras intentionally do not certify normal gameplay.
const out = resolve(process.env.TGG_REALITY_EVIDENCE_DIR || 'artifacts/reality-visual-review');
await mkdir(out, { recursive: true });
const html = '<!doctype html><meta charset=utf-8><style>body{margin:0;background:#201c17}</style><script type=module src="/__tgg-visual-reality-construction.js"></script>';
const source = [
  "import * as THREE from 'three';",
  "import { buildApartments } from '/src/world/game/apartment-scene.js';",
  "import { buildFamilyHome } from '/src/world/game/family-home.js';",
  "import { buildCorridor } from '/src/world/game/corridor-scene.js';",
  "import { buildNeighbourhood } from '/src/world/game/chester.js';",
  "const renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });",
  "renderer.setSize(800,500);",
  "renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;",
  "document.body.appendChild(renderer.domElement);",
  "const scene = new THREE.Scene(); scene.background = new THREE.Color('#443f37');",
  "window.__TGG_GEO__ = false; const parts = { apartments:buildApartments, home:buildFamilyHome, road:buildCorridor, chester:buildNeighbourhood }; let built = null; let last = null;",
  "scene.add(new THREE.HemisphereLight('#fff6e7','#64594f',2.05));",
  "const room = new THREE.DirectionalLight('#fff0dd',2.35); room.position.set(15,8,5);scene.add(room);",
  "const camera = new THREE.PerspectiveCamera(66,800/500,0.035,48);",
  "window.drawUnit = (kind,eye,target) => { if (kind !== last) { if (built) scene.remove(built.root); built = parts[kind]({settings:{dynamicLights:0,detail:'low',mobile:true}}); scene.add(built.root); last=kind; } for (const layer of built.geoPlaces || []) layer.update?.({x:eye[0], z:eye[2]}); camera.far = kind === 'road' ? 215 : 48; camera.updateProjectionMatrix(); camera.position.set(...eye);camera.lookAt(...target);renderer.render(scene,camera);return renderer.info.render.calls; };",
].join('\n');
const server = await createServer({
  root:process.cwd(), configFile:false, server:{ host:'127.0.0.1', port:4187, strictPort:true },
  plugins:[{
    name:'actual-reality-construction-visual',
    resolveId(id){ if (id==='/__tgg-visual-reality-construction.js') return id; },
    load(id){ if (id==='/__tgg-visual-reality-construction.js') return source; },
    configureServer(s){ s.middlewares.use((req,res,next)=>{if(req.url!=='/__tgg-visual-reality-construction') return next();res.setHeader('Content-Type','text/html');res.end(html);}); },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
  const page = await browser.newPage({viewport:{width:800,height:500}});
  page.on('pageerror', e=>console.error('render:',e.message));
  await page.goto('http://127.0.0.1:4187/__tgg-visual-reality-construction');
  await page.waitForFunction(()=>typeof window.drawUnit==='function');
  const views = {
    'family-garage':['home',[13.8,1.55,3.90],[11.3,0.86,-0.90]],
    'chester-market':['chester',[17.35,1.70,21.6],[14.3,1.15,19.7]],
    'south-richburg':['road',[53,4.8,350],[74,1.55,342]],
    'south-richburg-restroom':['road',[73.4,1.64,343.55],[81.4,1.08,342.45]],
    'north-richburg-restroom':['road',[-44,1.68,344],[-56,1.4,342]],
    'i77-forest':['road',[3,4.9,385],[-13,3.2,495]],
    '721-east-lobby':['apartments',[-8.1,1.72,-8],[-14.2,1.25,-12.1]],
    '721-east-leasing':['apartments',[2.7,1.63,-9],[5.8,1.21,-12.9]],
  };
  for (const [id, [kind,eye,target]] of Object.entries(views)) {
    const calls = await page.evaluate(([kind,eye,target])=>window.drawUnit(kind,eye,target),[kind,eye,target]);
    if (calls <= 0) throw new Error('No geometry rendered: '+id);
    await page.screenshot({path:out+'/'+id+'.png'});
    console.log('Regional scene-builder pixels: '+id+' ('+calls+' draws)');
  }
} finally { await browser?.close();await server.close(); }
