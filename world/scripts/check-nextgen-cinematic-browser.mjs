/** Pixel and draw-count proof for the actual compositor shaders. A tiny local
 * fixture may use software WebGL to test the shaders; this never opts a live
 * software GPU into the World feature or measures real-device frame rates. */
import assert from 'node:assert/strict';
import { createServer as http } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer as viteServer } from 'vite';

const address = '127.0.0.1';
const fixture = '/cinematic-optics-fixture';
const vite = await viteServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  appType: 'custom',
  server: { host: address, hmr: false, middlewareMode: true },
});
const server = http(async (req, res) => {
  if (req.url !== fixture) return vite.middlewares(req, res);
  const html = await vite.transformIndexHtml(fixture, `<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Cinematic optic fixture</title>
    </head><body><script type="module">
      import * as THREE from 'three';
      import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
      import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
      import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
      import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
      import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
      import { createNextgenDofPass, tuneNextgenBloom } from '/src/world/game/nextgen-cinematic.js';
      window.runOptics = () => {
        const width = 320, height = 200;
        const renderer = new THREE.WebGLRenderer({ antialias: false });
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        renderer.setClearColor('#121317');
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.info.autoReset = false;
        document.body.append(renderer.domElement);

        const camera = new THREE.PerspectiveCamera(55, width/height, 0.1, 75);
        camera.position.set(0,0,8);
        camera.lookAt(0,0,0);
        const scene = new THREE.Scene();
        const colors = ['#f0f3fa', '#182142'].map(color => new THREE.MeshBasicMaterial({ color }));
        const foregroundStripe = new THREE.PlaneGeometry(0.15,1.45);
        const backgroundStripe = new THREE.PlaneGeometry(0.46,7.2);
        for (let i = 0; i < 19; i++) {
          const object = new THREE.Mesh(foregroundStripe, colors[i % 2]);
          scene.add(object);
          object.position.set(-3.38 + i * .15, 0, 0);
        }
        for (let i = 0; i < 22; i++) {
          const object = new THREE.Mesh(backgroundStripe, colors[i % 2]);
          scene.add(object);
          object.position.set(1.42 + i * .46, 0, -11);
        }
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.19,20),
          new THREE.MeshBasicMaterial({ color:new THREE.Color().setRGB(6,4.5,2.8) }));
        bulb.position.set(0,1.1,0);
        scene.add(bulb);

        const composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene,camera));
        const geometryPass = new GTAOPass(scene,camera,width,height);
        geometryPass.blendIntensity = 0;
        composer.addPass(geometryPass);
        const dof = createNextgenDofPass(camera,{depthTexture:geometryPass.depthTexture});
        dof.setFocusDistance(8);
        composer.addPass(dof);
        const bloom = new UnrealBloomPass(new THREE.Vector2(width,height),0,0,1);
        bloom.enabled = false;
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        const gl = renderer.getContext();
        function take() {
          renderer.info.reset();
          composer.render();
          const rgba = new Uint8Array(width * height * 4);
          gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          return { rgba, calls: renderer.info.render.calls, error: gl.getError() };
        }

        const base = take();
        dof.enabled = true;
        const defocus = take();
        dof.setFocusDistance(19, 1.6);
        const farFocus = take();
        dof.setFocusDistance(5, 0.3);
        const thin = take();
        dof.setFocusDistance(5, 12);
        const thick = take();
        dof.enabled = false;
        tuneNextgenBloom(bloom, {settings:{id:'pc-ultra',post:true,bloom:.3},sceneHint:'stage'});
        const practical = take();
        tuneNextgenBloom(bloom, {settings:{id:'pc-ultra',post:true,bloom:.3},enabled:false});
        const off = take();
        function change(a,b,x0,y0,x1,y1) {
          let diff = 0, count = 0;
          for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) for (let c=0;c<3;c++) {
            const index = (y*width+x)*4+c;
            diff += Math.abs(a.rgba[index]-b.rgba[index]);
            count++;
          }
          return diff/count;
        }
        const active = {
          foregroundDelta: change(base,defocus,84,86,140,115),
          backgroundDelta: change(base,defocus,180,73,245,123),
          lampHaloDelta: change(base,practical,166,121,170,131),
          lampBase: change(base,base,166,121,170,131),
          restoredFrameDelta: change(base,off,0,0,width,height),
          addedDofDraws: defocus.calls - base.calls,
          farFocusBackgroundDelta: change(base,farFocus,180,73,245,123),
          farFocusForegroundDelta: change(base,farFocus,84,86,140,115),
          thinFocusForegroundDelta: change(base,thin,84,86,140,115),
          thickFocusForegroundDelta: change(base,thick,84,86,140,115),
          gl: [base.error,defocus.error,practical.error,off.error,farFocus.error,thin.error,thick.error],
        };
        for (const pass of composer.passes) pass.dispose?.();
        composer.dispose();
        const geos = new Set(), mats = new Set();
        scene.traverse(node => {
          if (!node.isMesh) return;
          geos.add(node.geometry); mats.add(node.material);
        });
        geos.forEach(geo => geo.dispose()); mats.forEach(mat => mat.dispose());
        renderer.dispose();
        return active;
      };
    </script></body></html>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
});
await new Promise(done => server.listen(0,address,done));
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /THREE|WebGL/i.test(message.text())) errors.push(message.text()); });
  await page.goto(`http://${address}:${server.address().port}${fixture}`);
  await page.waitForFunction(() => typeof window.runOptics === 'function');
  const proof = await page.evaluate(() => window.runOptics());
  console.log('TGG_NEXTGEN_OPTICS_BROWSER', JSON.stringify(proof));
  assert.deepEqual(errors, []);
  assert.deepEqual(proof.gl, [0,0,0,0,0,0,0]);
  assert.ok(proof.foregroundDelta < 1, 'focused detail must remain sharp');
  assert.ok(proof.backgroundDelta > 8, 'geometry far from the focal plane must really blur');
  assert.ok(proof.lampHaloDelta > 2, 'luminous practicals must really add a halo');
  assert.ok(proof.restoredFrameDelta < 1, 'switching both effects off must restore the scene');
  assert.ok(proof.farFocusBackgroundDelta < 1 && proof.farFocusForegroundDelta > 8,
    'moving the focal plane must trade which geometry is sharp');
  assert.ok(proof.thinFocusForegroundDelta > 8 && proof.thickFocusForegroundDelta < 1,
    'thickness changes which depths join the sharp band, not every pixel');
  assert.equal(proof.addedDofDraws, 1, 'DOF must add just one fullscreen draw');
} finally {
  await browser?.close();
  await vite.close();
  await new Promise(done => server.close(done));
}
