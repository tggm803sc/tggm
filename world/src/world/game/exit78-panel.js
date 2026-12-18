import * as THREE from 'three';
import { EXIT78_TRIAL, exit78Receipt, exit78Route } from '../exit78-race.js';
import { EXIT78_CIRCUIT, circuitLegs, circuitGhost } from '../exit78-circuit.js';
import { speedKmh } from '../driving.js';
import { buildVehicle } from './vehicle-factory.js';
import { startTrial, driveTrial, ROLLING_SPEED } from './exit78-drive.js';
import './exit78-panel.css';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { NextgenReflectionsPass, reflectionPlan } from './nextgen-reflections.js';
import { tuneNextgenBloom } from './nextgen-cinematic.js';
import { disposePostChain, inspectWebGlRenderer, resizePostChain } from './render-resources.js';
import { isWeakGpu } from './android-performance.js';
import { applyNextgenMaterialDetail, releaseNextgenMaterialDetail } from '../reality/nextgen-materials.js';


const bindings = {
  arrowup: 'accelerate', w: 'accelerate', arrowdown: 'brake', s: 'brake',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', h: 'flash', n: 'boost',
};

export function openExit78Trial({ onClose, getRivalOffers, onRivalBegin, onRivalSettle, getRivalBackup, graphics = {} } = {}) {
  if (document.querySelector('.w-exit78')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'w-exit78';
  dialog.setAttribute('aria-labelledby', 'w-exit78-name');
  dialog.innerHTML = `
    <header><div><small>TGG MOTOR CLUB · CLOSED COURSE</small><h2 id="w-exit78-name">I-77 / Exit 78</h2></div>
      <button type="button" data-exit autofocus>Back to Garage</button></header>
    <details data-midnight class="w-exit78-midnight" hidden>
      <summary>Midnight Rivals · Pink Slip &amp; Beat Slip</summary>
      <p>Fictional stakes only. Rival bosses run next to you on the closed course. Your current ride, borrowed cars and music files are never at stake.</p>
      <div class="w-exit78-options">
        <label>Rival boss <select data-rival></select></label>
        <label>Wager type <select data-stake-kind><option value="stem">Beat Slip · stem rights</option>
          <option value="car">Pink Slip · custom car</option></select></label>
        <label>Eligible stake <select data-stake></select></label>
      </div>
      <p data-offer></p>
      <button type="button" data-review-stake>Review wager</button>
      <div data-wager-confirm hidden>
        <p data-confirm-text></p>
        <label><input type="checkbox" data-ack-wager> I understand the in-game stake and the result.</label>
        <button type="button" data-confirm-stake disabled>Back up career &amp; stage wager</button>
        <button type="button" data-cancel-confirm>Cancel wager</button>
      </div>
      <button type="button" data-download-backup hidden>Download latest pre-wager backup</button>
    </details>
    <div data-stage></div>
    <div class="w-exit78-readout"><strong data-phase role="status"></strong><span data-stats></span></div><p data-wager-status role="status" hidden></p>
    <div class="w-exit78-options"><label>Practice course <select data-course>
      <option value="${EXIT78_TRIAL.id}">Exit 78 Sprint</option><option value="${EXIT78_CIRCUIT.id}">Goldline Circuit · one lap</option>
      </select></label><label>Loaner setup <select data-setup><option value="stock">Stock</option><option value="sport">Sport ECU + neon kit</option></select></label>
      <label><input type="checkbox" data-nos> Enable nitrous</label><button type="button" data-retry>Reset trial</button></div>
    <div class="w-exit78-controls"><button type="button" data-input="left" aria-label="Steer left">◀</button>
      <button type="button" data-input="right" aria-label="Steer right">▶</button><button type="button" data-input="brake">Brake</button>
      <button type="button" data-input="accelerate">Gas</button><button type="button" data-input="flash">Flash lights</button>
      <button type="button" data-input="boost">Nitrous</button></div>
    <small>Keyboard: arrows or WASD, H to flash, N for nitrous. The practice trial uses a loaner and never changes your career.</small>`;
  const $ = (selector) => dialog.querySelector(selector);
  const stage = $('[data-stage]');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121a35);
  scene.fog = new THREE.Fog(0x121a35, 36, 104);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 130);
  const high = ['pc-high','pc-ultra','pc','tv'].includes(graphics.profile)
    && !window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: high ? 'high-performance' : 'low-power' });
  renderer.setPixelRatio(Math.min(1.4, window.devicePixelRatio || 1));
  stage.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xaacbff, 0x363141, 2.7));
  const sun = new THREE.DirectionalLight(0xffdaa6, 2.2);
  sun.position.set(13, 21, 10);
  scene.add(sun);
  const roadX = EXIT78_TRIAL.laneX;
  const sprintTrack = new THREE.Group(), circuitTrack = new THREE.Group();
  scene.add(sprintTrack, circuitTrack);
  let track = sprintTrack;
  const box = (w, h, d, x, y, z, color, emissive = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, emissive }));
    mesh.position.set(x, y, z);
    track.add(mesh);
    return mesh;
  };
  box(175, 0.3, 180, 55, -0.38, 153, 0x243047);
  // One seamless ribbon around the oval, not overlapping slabs.
  const positions = [], indices = [];
  let j = 0;
  for (const { start, end, dx, dz } of circuitLegs) {
    if (j === 0) positions.push(start.x + dz * 7.5, -.01, start.z - dx * 7.5,
      start.x - dz * 7.5, -.01, start.z + dx * 7.5);
    positions.push(end.x + dz * 7.5, -.01, end.z - dx * 7.5,
      end.x - dz * 7.5, -.01, end.z + dx * 7.5);
    indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3);
    j += 2;
  }
  const ovalGeometry = new THREE.BufferGeometry();
  ovalGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ovalGeometry.setIndex(indices);
  ovalGeometry.computeVertexNormals();
  const oval = new THREE.Mesh(ovalGeometry, new THREE.MeshStandardMaterial({ color:0x242833, side:THREE.DoubleSide }));
  circuitTrack.add(oval);
  // The common terrain stays visible behind either course.
  scene.add(sprintTrack.children[0]);
  const asphalt = box(15, 0.16, 130, roadX, -0.09, 151, 0x242833);
  const renderSettings = { id:graphics.profile, detail:graphics.profile === 'pc-ultra' || graphics.profile === 'tv' ? 'ultra' : 'high',
    mobile:!high, post:true, bloom:0.18 };
  let nextgenComposer = null;
  const reflective = high && graphics.realisticLighting === true;
  if (high) {
    dialog.dataset.nextgenRace = reflective ? 'wet' : 'high';
    if (reflective) {
      asphalt.material.color.setHex(0x131c29);
      asphalt.material.roughness = 0.32;
      asphalt.material.metalness = 0.27;
    }
    // One shared, static batch. No additional physics pieces or stops on track.
    const glows = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
      new THREE.MeshBasicMaterial({ color:0xffffff }), 12);
    const dummy = new THREE.Object3D();
    for (let i=0;i<12;i++) {
      dummy.position.set(roadX+(i%2===0?-1:1)*7.65, 0.58, 102+Math.floor(i/2)*19);
      dummy.scale.set(.055,.035,3.8);
      dummy.updateMatrix();
      glows.setMatrixAt(i,dummy.matrix);
      glows.setColorAt(i, new THREE.Color(i%2===0?'#36ddff':'#faab78').multiplyScalar(1.6));
    }
    sprintTrack.add(glows);
    const webgl2=renderer.capabilities.isWebGL2;
    const halfFloat=webgl2 && renderer.extensions.has('EXT_color_buffer_float');
    const constrained=isWeakGpu(inspectWebGlRenderer(renderer));
    const plan=reflectionPlan({ settings:renderSettings, optedIn:reflective, webgl2, halfFloat, constrained,
      wetness:.7, surfaces:1, qualityStep:0 });
    if (plan.enabled || (webgl2 && halfFloat && !constrained && graphics.bloom !== false)) {
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
      nextgenComposer=new EffectComposer(renderer);
      nextgenComposer.addPass(new RenderPass(scene,camera));
      if(plan.enabled) {
        const ssr=new NextgenReflectionsPass(renderer,scene,camera);
        ssr.configure([asphalt, oval],plan);
        nextgenComposer.addPass(ssr);
      }
      if(graphics.bloom!==false) {
        const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.15,.28,.84);
        tuneNextgenBloom(bloom,{settings:renderSettings,sceneHint:'vehicle',reducedMotion:graphics.reducedMotion===true});
        nextgenComposer.addPass(bloom);
      }
      nextgenComposer.addPass(new OutputPass());
    }
  }
  function detailRaceVehicle(vehicle) {
    if (!high) return;
    vehicle.traverse(node=>{
      for (const material of [].concat(node.material || [])) {
        if(material?.userData?.tggNextgenSurface) applyNextgenMaterialDetail(material,renderSettings,
          { maxTextureSize:renderer.capabilities.maxTextureSize, anisotropy:4 });
      }
    });
  }
  for (const side of [-1, 1]) {
    box(0.22, 0.68, 122, roadX + side * 7.7, 0.31, 151, 0x5a6d8a);
    box(0.11, 0.02, 122, roadX + side * 6.45, 0.01, 151, 0xeae0c3);
    for (let i = 100; i <= 200; i += 20) {
      box(0.2, 5.8, 0.2, roadX + side * 8.2, 2.9, i, 0x506885);
      box(1.2, 0.13, 0.38, roadX + side * 7.8, 5.8, i, 0xf7b449, 0xd48b22);
    }
  }
  for (let i = 100; i < 209; i += 7) box(0.12, 0.018, 2.9, roadX, 0.012, i, 0xa49d8b);
  const gateLights = (x, z, dx, dz, width) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = Math.atan2(dx, dz);
    track.add(group);
    const light = new THREE.MeshStandardMaterial({ color: 0x688bbe, emissive: 0x2f7fff });
    const pieces = [[.22,3.3,.28,-width,1.65], [.22,3.3,.28,width,1.65],
      [width * 2,.22,.32,0,3.3], [.46,.24,.46,-width,3.52], [.46,.24,.46,width,3.52]];
    for (const [w,h,d,px,py] of pieces) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), light);
      piece.position.set(px,py,0);
      group.add(piece);
    }
    return light;
  };
  const sprintGates = EXIT78_TRIAL.gates.map(z => gateLights(roadX, z, 0, -1, EXIT78_TRIAL.halfWidth));
  track = circuitTrack;
  const curbBatch = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshStandardMaterial({ color:0xffd46d, emissive:0x66501c }), circuitLegs.length * 2);
  const curb = new THREE.Object3D();
  let piece = 0;
  for (const { start, end, dx, dz, length } of circuitLegs) {
    const x = (start.x + end.x)/2, z = (start.z + end.z)/2;
    for (const side of [-1, 1]) {
      curb.position.set(x + side * dz * 7.1,.04,z - side * dx * 7.1);
      curb.rotation.y = Math.atan2(dx,dz);
      curb.scale.set(.18,.08,length);
      curb.updateMatrix();
      curbBatch.setMatrixAt(piece++,curb.matrix);
    }
  }
  circuitTrack.add(curbBatch);
  const circuitGates = EXIT78_CIRCUIT.gates.map(({ x,z,dx,dz }) => gateLights(x,z,dx,dz,EXIT78_CIRCUIT.halfWidth));
  const loaner = buildVehicle('performance-sedan', { paint: '#467af5' });
  detailRaceVehicle(loaner);
  scene.add(loaner);
  const wagerCars = new Map();
  const rivals = new Map();
  let playerCar = loaner;
  const kit = new THREE.Group();
  const kitMaterial = new THREE.MeshStandardMaterial({ color: 0x171b28, metalness: 0.5, roughness: 0.33 });
  const neonMaterial = new THREE.MeshStandardMaterial({ color: 0x80eafa, emissive: 0x1ccbef, emissiveIntensity: 2.3 });
  const trim = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    kit.add(mesh);
  };
  for (const side of [-1, 1]) {
    trim(0.23, 0.11, 2.08, side * 0.99, 0.32, 0, kitMaterial);
    trim(0.07, 0.04, 1.8, side * 1.07, 0.27, 0, neonMaterial);
  }
  trim(1.96, 0.12, 0.25, 0, 0.34, -1.88, kitMaterial);
  trim(1.62, 0.045, 0.045, 0, 0.26, -1.96, neonMaterial);
  loaner.add(kit);
  const beams = new THREE.SpotLight(0xe0f1ff, 0, 28, 0.48, 0.45);
  beams.position.set(0, 0.64, 1.3);
  beams.target.position.set(0, 0, 17);
  loaner.add(beams, beams.target);

  const scope = new AbortController();
  const listen = (target, name, callback, options = {}) => target.addEventListener(name, callback, { ...options, signal: scope.signal });
  const keys = new Set(), pointers = new Map();
  const course = $('[data-course]'), setup = $('[data-setup]'), opt = $('[data-nos]'), phase = $('[data-phase]'), stats = $('[data-stats]');
  let attempt, frame = 0, previous = 0, accumulator = 0, flashAt = -Infinity, pendingFlash = false, closed = false;
  let offers = [], ticket = null, rival = null, rivalCar = null, wagerDone = false, leaveWarning = false;
  const picker = $('[data-midnight]'), selection = $('[data-rival]'), wagerKind = $('[data-stake-kind]');
  const stakeInput = $('[data-stake]'), offerLine = $('[data-offer]'), review = $('[data-review-stake]');
  const confirmation = $('[data-wager-confirm]'), acknowledge = $('[data-ack-wager]'), confirmWager = $('[data-confirm-stake]');
  const wagerStatus = $('[data-wager-status]'), backupButton = $('[data-download-backup]');
  const retry = $('[data-retry]'), exitButton = $('[data-exit]');
  const option = (label, id) => new Option(label, id);
  const updateStatus = (line) => { wagerStatus.hidden = !line; wagerStatus.textContent = line; };
  const hideConfirmation = () => { confirmation.hidden = true; acknowledge.checked = false; confirmWager.disabled = true; };
  const currentOffer = () => offers.find(({ id }) => id === selection.value);
  const fillStakes = () => {
    hideConfirmation();
    const offer = currentOffer();
    const stakes = offer?.[wagerKind.value === 'car' ? 'carStakes' : 'stemStakes'] || [];
    stakeInput.replaceChildren(...stakes.map((stake) => option(stake.name, stake.id)));
    stakeInput.disabled = !stakes.length;
    review.disabled = !stakes.length;
    const courseName = offer?.route === EXIT78_CIRCUIT.id ? 'Goldline Circuit' : 'Exit 78 Sprint';
    const prize = wagerKind.value === 'car' ? offer?.carName : offer?.stemName;
    offerLine.textContent = stakes.length
      ? `${courseName} · Prize: ${prize}. Beat ${offer.name}’s ${offer.seconds.toFixed(1)} s.`
      : wagerKind.value === 'car'
        ? 'Keep a painted or tuned spare in the garage, and choose a rival whose prize model you do not own.'
        : 'No eligible stem rights for this rival.';
  };
  const refreshOffers = () => {
    const oldRival = selection.value;
    offers = getRivalOffers?.() || [];
    selection.replaceChildren(...offers.map((item) => option(item.crew ? `${item.name} · ${item.crew}` : item.name, item.id)));
    if (offers.some(({ id }) => id === oldRival)) selection.value = oldRival;
    fillStakes();
    backupButton.hidden = !getRivalBackup?.();
  };
  function raceVehicle(cache, id, paint, key) {
    if (!cache.has(key)) {
      const car = buildVehicle(id, paint ? { paint } : {});
      detailRaceVehicle(car);
      scene.add(car);
      cache.set(key, car);
    }
    return cache.get(key);
  }
  const clear = () => { keys.clear(); pointers.clear(); previous = 0; accumulator = 0; pendingFlash = false; };
  const reset = () => {
    clear();
    playerCar.visible = false;
    if (rivalCar) rivalCar.visible = false;
    const wagerId = ticket?.kind === 'car' ? ticket.stakeId : null;
    playerCar = wagerId ? raceVehicle(wagerCars, wagerId, ticket.paint, wagerId + '|' + ticket.paint) : loaner;
    playerCar.visible = true;
    playerCar.add(beams, beams.target);
    if (rival) {
      rivalCar = raceVehicle(rivals, rival.vehicle, rival.paint, rival.id);
      rivalCar.visible = true;
    }
    attempt = startTrial({
      tuned: wagerId ? ticket.tuned : setup.value === 'sport', nitrous: opt.checked,
      rolling: !!ticket, vehicleId: wagerId, route: ticket ? ticket.route : course.value,
    });
    circuitTrack.visible = attempt.race.route === EXIT78_CIRCUIT.id;
    sprintTrack.visible = !circuitTrack.visible;
    flashAt = -Infinity;
    kit.visible = attempt.tuned && playerCar === loaner;
    wagerDone = false;
    leaveWarning = false;
    exitButton.textContent = 'Back to Garage';
  };
  const cancelEntry = () => {
    if (!wagerDone && attempt.race.phase === 'running') return;
    const wasSettled = wagerDone;
    ticket = rival = null;
    picker.hidden = !getRivalOffers;
    retry.textContent = 'Reset trial';
    reset();
    refreshOffers();
    if (!wasSettled) updateStatus('Staged wager canceled. No stake was transferred.');
  };
  const settle = (race) => {
    const result = onRivalSettle?.(ticket, race);
    wagerDone = true;
    const message = result?.ok
      ? result.outcome === 'won' ? 'Rival beaten. The prize was saved and your stake stayed yours.'
        : result.outcome === 'lost' ? `Round lost. ${ticket.stakeName} transferred to the rival. Your pre-wager backup is available.`
          : 'Tie. Both stakes stayed with their owners.'
      : result?.reason || 'No result was saved. No stake was transferred.';
    updateStatus(message);
    backupButton.hidden = !getRivalBackup?.();
    return result;
  };
  const closeRequested = () => {
    if (ticket && !wagerDone && attempt.race.phase === 'running') {
      if (!leaveWarning) {
        leaveWarning = true;
        exitButton.textContent = 'Forfeit & leave';
        updateStatus(`The race started. Press Forfeit & leave to give up ${ticket.stakeName}.`);
        return;
      }
      settle({ ...attempt.race, phase: 'aborted' });
    }
    dialog.close();
  };
  const observe = new ResizeObserver(() => {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    resizePostChain(nextgenComposer,renderer,width,height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  function cleanup() {
    if (closed) return;
    closed = true;
    scope.abort();
    observe.disconnect();
    cancelAnimationFrame(frame);
    disposePostChain(nextgenComposer);
    nextgenComposer=null;
    const assets = new Set();
    scene.traverse((entry) => {
      if (entry.geometry) assets.add(entry.geometry);
      for (const mat of [].concat(entry.material || [])) {
        releaseNextgenMaterialDetail(mat);
        for (const field of Object.values(mat)) if (field?.isTexture) assets.add(field);
        assets.add(mat);
      }
      if (entry.isLight) entry.dispose?.();
    });
    for (const asset of assets) asset.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    dialog.remove();
    onClose?.();
  }
  for (const b of dialog.querySelectorAll('[data-input]')) {
    listen(b, 'pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (b.dataset.input === 'flash') pendingFlash = true;
      b.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, b.dataset.input);
    });
    for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(b, name, (e) => pointers.delete(e.pointerId));
  }
  listen(window, 'blur', clear);
  listen(document, 'visibilitychange', clear);
  listen(renderer.domElement, 'webglcontextlost', (e) => { e.preventDefault(); dialog.close(); });
  listen(window, 'keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.target?.matches('input,select')) return;
    const key = event.key.toLowerCase();
    if (!bindings[key] && key !== 'escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (key === 'escape') {
      if (!event.repeat) closeRequested();
    } else keys.add(key);
    if (key === 'h' && !event.repeat) pendingFlash = true;
  }, { capture: true });
  listen(window, 'keyup', (e) => { keys.delete(e.key.toLowerCase()); }, { capture: true });
  listen(dialog, 'cancel', (event) => { event.preventDefault(); closeRequested(); });
  listen(exitButton, 'click', closeRequested);
  listen($('[data-input=flash]'), 'click', (event) => { if (event.detail === 0) pendingFlash = true; });
  listen(retry, 'click', () => ticket ? cancelEntry() : reset());
  listen(course, 'change', () => { if (!ticket) reset(); });
  listen(setup, 'change', () => { if (!ticket) reset(); });
  listen(opt, 'change', () => { if (!ticket) reset(); });
  listen(selection, 'change', fillStakes);
  listen(wagerKind, 'change', fillStakes);
  listen(stakeInput, 'change', hideConfirmation);
  listen(review, 'click', () => {
    if (ticket || attempt.race.phase === 'running') return;
    const offer = currentOffer();
    const kind = wagerKind.value;
    const stake = offer?.[kind === 'car' ? 'carStakes' : 'stemStakes'].find((entry) => entry.id === stakeInput.value);
    if (!stake) return;
    confirmation.hidden = false;
    acknowledge.checked = false;
    confirmWager.disabled = true;
    $('[data-confirm-text]').textContent = `Stake: ${stake.name}. Prize: ${kind === 'car' ? offer.carName : offer.stemName}. Once you flash at rolling pace, a slower finish, timeout, going off course, or confirmed forfeit loses this fictional stake. A verified backup is required first.`;
    acknowledge.focus();
  });
  listen($('[data-cancel-confirm]'), 'click', () => { hideConfirmation(); review.focus(); });
  listen(acknowledge, 'change', () => { confirmWager.disabled = !acknowledge.checked; });
  listen(confirmWager, 'click', () => {
    if (!acknowledge.checked || ticket || attempt.race.phase === 'running') return;
    const result = onRivalBegin?.({ rivalId: selection.value, kind: wagerKind.value, stakeId: stakeInput.value, confirmed: true });
    if (!result?.ok) { updateStatus(result?.reason || 'No wager was staged.'); return; }
    ticket = result.ticket;
    rival = currentOffer();
    hideConfirmation();
    picker.open = false;
    picker.hidden = true;
    retry.textContent = 'Cancel staged wager';
    reset();
    updateStatus(`Career backup verified. ${rival.name}: ${rival.seconds.toFixed(1)} s to beat. Roll forward, then flash the headlights.`);
    retry.focus();
  });
  listen(backupButton, 'click', () => {
    const backup = getRivalBackup?.();
    if (!backup) return;
    const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TGG-World-midnight-career-backup.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  listen(dialog, 'close', cleanup);
  const timestep = 1/60;
  function render(now) {
    if (closed) return;
    const held = new Set([...keys].map((key) => bindings[key]).concat([...pointers.values()]));
    const inputs = Object.fromEntries([...held].map((name) => [name, true]));
    if (previous && !document.hidden) accumulator += Math.min(0.1, (now - previous) / 1000);
    previous = now;
    while (accumulator >= timestep) {
      const old = attempt.race.phase;
      attempt = driveTrial(attempt, { ...inputs, flash: ticket ? pendingFlash : inputs.flash || pendingFlash }, timestep);
      pendingFlash = false;
      if (old === 'armed' && attempt.race.phase === 'running') flashAt = now;
      accumulator -= timestep;
    }
    const { car, race } = attempt;
    playerCar.position.set(car.x, 0, car.z);
    playerCar.rotation.y = car.heading;
    if (ticket && rivalCar) {
      const progress = Math.min(1.025, race.seconds / rival.seconds) ** 1.16;
      const start = EXIT78_TRIAL.start.z, finish = EXIT78_TRIAL.gates.at(-1);
      if (circuitTrack.visible) {
        const ghost = circuitGhost(progress);
        rivalCar.position.set(ghost.x, 0, ghost.z);
        rivalCar.rotation.y = ghost.heading;
      } else {
        rivalCar.position.set(roadX + 3.6, 0, start - (start - finish) * progress);
        rivalCar.rotation.y = Math.PI;
      }
    }
    if (ticket && !wagerDone && race.rollingStarted && ['finished', 'timed-out', 'aborted'].includes(race.phase)) settle(race);
    else if (ticket && !wagerDone && race.phase === 'aborted') {
      wagerDone = true;
      updateStatus('You left the staging marks before a rolling flash. No stake was transferred.');
    }
    beams.intensity = now - flashAt < 240 ? 180 : 13;
    const dx = circuitTrack.visible ? Math.sin(car.heading) : 0;
    const dz = circuitTrack.visible ? Math.cos(car.heading) : -1;
    camera.position.set(car.x - dx * 7.2, 3.9, car.z - dz * 7.2);
    camera.lookAt(car.x + dx * 8, 1.15, car.z + dz * 8);
    const gates = circuitTrack.visible ? circuitGates : sprintGates;
    for (let i = 0; i < gates.length; i++) {
      const next = i === race.gate;
      gates[i].emissive.setHex(i < race.gate ? 0x15c978 : next ? 0xff881f : 0x10274c);
      gates[i].emissiveIntensity = next && high && !graphics.reducedMotion
        ? 1.15 + Math.sin(now * .006) * .24 : 1;
    }
    if(nextgenComposer) nextgenComposer.render();
    else renderer.render(scene, camera);
    const receipt = exit78Receipt(race);
    const line = receipt ? `Finished · ${(receipt.milliseconds / 1000).toFixed(2)} s`
      : ({ armed: ticket ? car.speed >= ROLLING_SPEED.min ? 'Rolling pace · Flash headlights now' : 'Roll forward first · Then flash headlights' : 'Flash headlights to start',
        running: ticket ? `Race ${rival.name} · ${circuitTrack.visible ? 'Follow the amber checkpoint' : 'All three checkpoints'}`
          : circuitTrack.visible ? 'Follow the amber checkpoint' : 'Run all three checkpoints',
        aborted: ticket ? 'Round ended · Off course' : 'Off course · Reset to retry',
        'timed-out': ticket ? 'Round ended · Time expired' : 'Time expired · Reset to retry' })[race.phase];
    if (phase.textContent !== line) phase.textContent = line;
    stats.textContent = `${race.gate}/${exit78Route(race.route).gates.length} gates · ${speedKmh(car)} km/h · ${race.seconds.toFixed(1)} s · NOS ${attempt.nitrous ? race.remaining.toFixed(1)+' s' : 'off'}`;
    course.disabled = setup.disabled = opt.disabled = !!ticket || race.phase === 'running';
    retry.disabled = !!ticket && race.phase === 'running';
    if (ticket) retry.textContent = wagerDone ? 'Return to Practice Trial' : 'Cancel staged wager';
    $('[data-input="boost"]').disabled = !attempt.nitrous || race.remaining < timestep;
    frame = requestAnimationFrame(render);
  }
  try {
    document.body.append(dialog);
    dialog.showModal();
    reset();
    picker.hidden = !getRivalOffers;
    refreshOffers();
    observe.observe(stage);
    frame = requestAnimationFrame(render);
  } catch (error) {
    cleanup();
    throw error;
  }
}
