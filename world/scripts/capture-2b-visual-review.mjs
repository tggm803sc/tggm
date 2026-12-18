import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Geometry review only. Inspection lights/cameras intentionally do not certify normal gameplay.
const out = resolve(process.env.TGG_2B_PIXELS_DIR || 'artifacts/2b-visual-review');
await mkdir(out, { recursive: true });
const html = '<!doctype html><meta charset=utf-8><style>body{margin:0;background:#201c17}</style><script type=module src="/__tgg-visual-unit-2b.js"></script>';
const source = [
  "import * as THREE from 'three';",
  "import { buildApartments } from '/src/world/game/apartment-scene.js';",
  "const renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });",
  "renderer.setSize(800,500);",
  "renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;",
  "document.body.appendChild(renderer.domElement);",
  "const scene = new THREE.Scene(); scene.background = new THREE.Color('#443f37');",
  "const built = buildApartments({ settings:{ dynamicLights:0 } }); scene.add(built.root);",
  "scene.add(new THREE.HemisphereLight('#fff6e7','#64594f',2.05));",
  "const room = new THREE.DirectionalLight('#fff0dd',2.35); room.position.set(15,8,5);scene.add(room);",
  "const camera = new THREE.PerspectiveCamera(66,800/500,0.035,48);",
  "window.drawUnit = (eye,target) => { camera.position.set(...eye);camera.lookAt(...target);renderer.render(scene,camera);return renderer.info.render.calls; };",
].join('\n');
const server = await createServer({
  root:process.cwd(), configFile:false, server:{ host:'127.0.0.1', port:4187, strictPort:true },
  plugins:[{
    name:'actual-unit-2b-visual',
    resolveId(id){ if (id==='/__tgg-visual-unit-2b.js') return id; },
    load(id){ if (id==='/__tgg-visual-unit-2b.js') return source; },
    configureServer(s){ s.middlewares.use((req,res,next)=>{if(req.url!=='/__tgg-visual-unit-2b') return next();res.setHeader('Content-Type','text/html');res.end(html);}); },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
  const page = await browser.newPage({viewport:{width:800,height:500}});
  page.on('pageerror', e=>console.error('render:',e.message));
  await page.goto('http://127.0.0.1:4187/__tgg-visual-unit-2b');
  await page.waitForFunction(()=>typeof window.drawUnit==='function');
  const views = {
    bed:[[12.15,1.50,3.28],[15.44,0.68,4.55]],
    bath:[[8.30,1.45,0.16],[9.06,0.92,1.02]],
    kitchen:[[8.95,1.60,-0.76],[12.02,1.21,-2.33]],
    living:[[10.42,1.64,3.25],[7.28,0.70,4.73]],
    studio:[[16.42,1.61,0.82],[14.92,1.12,-1.42]],
  };
  for (const [id, [eye,target]] of Object.entries(views)) {
    const calls = await page.evaluate(([eye,target])=>window.drawUnit(eye,target),[eye,target]);
    if (calls <= 0) throw new Error('No geometry rendered: '+id);
    await page.screenshot({path:out+'/2b-'+id+'.png'});
    console.log('2B scene-builder pixels: '+id+' ('+calls+' draws)');
  }
} finally { await browser?.close();await server.close(); }

