/**
 * Street-driving presentation: no physics or save writes. Pools are bounded,
 * window sizes come from the active class, and nothing is allocated in the
 * scene until a qualified drift or shift. The original vehicle camera remains
 * unchanged unless the caller opts in to the street-driving presentation.
 */
import * as THREE from 'three';

export const STREET_DRIVE_BUDGET = Object.freeze({ marks: 96, smoke: 26, pipes: 2 });
const MARK_LIFETIME = 5.5;
const SMOKE_LIFETIME = .78;
const POP_LIFETIME = .12;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const amount = value => value === true ? 1 : clamp(finite(value), 0, 1);
const approach = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const shiftPoints = [.19, .36, .55, .74, .91];
const revScales = [0, .19, .205, .225, .245, .255, .24];

/** A speed-based, hysteretic automatic rev model. Its outputs only drive
 * camera/audio/particles; it never changes transmission or vehicle physics. */
export function streetEngineFrame({ speed = 0, throttle = 0, boost = 0, config, previousGear = 0 } = {}) {
  const maximum = Math.max(12, finite(config?.tuning?.maxSpeed, 26));
  const bike = config?.id === 'motorcycle' || finite(config?.dimensions?.width, 2) < 1;
  const cargo = finite(config?.dimensions?.height, 1.5) >= 1.95;
  const setup = bike ? [1050, 9600, 2] : cargo ? [700, 4900, 6] : [750, 6700, 4];
  const [idleRpm, redlineRpm, cylinders] = setup;
  const load = amount(throttle);
  const boosted = amount(boost);
  const ratio = clamp(Math.abs(finite(speed)) / maximum, 0, 1.3);
  let gear = clamp(Math.trunc(finite(previousGear, 0)), -1, 6);
  if (speed < -.5) gear = -1;
  else if (Math.abs(speed) < .7) gear = 0;
  else {
    if (gear < 1) {
      gear = 1 + shiftPoints.filter(point => ratio >= point + load * .016).length;
    } else {
      while (gear < 6 && ratio >= shiftPoints[gear - 1] + load * .016) gear++;
      while (gear > 1 && ratio < shiftPoints[gear - 2] - .04) gear--;
    }
  }
  const offset = gear > 1 ? shiftPoints[gear - 2] : 0;
  const pull = gear > 0 ? Math.max(0, ratio - offset) / revScales[gear] : gear === -1 ? ratio * 2.8 : 0;
  const base = gear > 1 ? .32 : 0;
  const band = clamp(base + pull * .6 + load * (gear === 0 ? .26 : .08) + boosted * .10, 0, 1);
  return {
    gear,
    rpm: Math.round(idleRpm + (redlineRpm - idleRpm) * band),
    upshift: previousGear > 0 && gear > previousGear && load >= .47,
    engineConfig: { idleRpm, redlineRpm, cylinders, idleGain:.075, fullGain:.22 },
  };
}

function localPoint(x, z, heading, localX, localZ) {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  return { x:x + localX * cos + localZ * sin, z:z - localX * sin + localZ * cos };
}

/** A single indexed, depth-tested batch. Each lane mark has independent
 * fading (vertex alpha), so disposing a pool never leaves a dark plane. */
function markBatch() {
  const capacity = STREET_DRIVE_BUDGET.marks;
  const position = new Float32Array(capacity * 12);
  const alpha = new Float32Array(capacity * 4);
  const ix = [];
  for (let i=0;i<capacity;i++) { const v=i*4; ix.push(v,v+2,v+1,v+1,v+2,v+3); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('opacity', new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(ix);
  const material = new THREE.ShaderMaterial({
    vertexShader: `attribute float opacity; varying float markAlpha;
      void main() { markAlpha=opacity; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying float markAlpha; void main() {
      if(markAlpha<.004) discard; gl_FragColor=vec4(.045,.044,.043,markAlpha);
      #include <colorspace_fragment>
    }`,
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, side:THREE.DoubleSide,
    forceSinglePass:true,
  });
  const object = new THREE.Mesh(geometry,material);
  object.name = 'street-drive-tire-marks';
  object.frustumCulled = false;
  object.renderOrder = 1;
  return { object, position, alpha, slots:new Array(capacity).fill(null), cursor:0 };
}

function smokeBatch() {
  const capacity=STREET_DRIVE_BUDGET.smoke;
  const position = new Float32Array(capacity * 3);
  const alpha = new Float32Array(capacity);
  const radius = new Float32Array(capacity);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('opacity',new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('radius',new THREE.BufferAttribute(radius,1).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    vertexShader: `attribute float opacity; attribute float radius; varying float smokeAlpha;
      void main() {
        smokeAlpha=opacity;
        vec4 view=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(480.*radius/max(1.,-view.z),1.,66.);
      }`,
    fragmentShader: `varying float smokeAlpha; void main() {
      vec2 p=gl_PointCoord-vec2(.5);
      float r=length(p);
      float fade=smokeAlpha*(1.-smoothstep(.04,.49,r));
      if(fade<.004) discard; gl_FragColor=vec4(.46,.46,.44,fade);
      #include <colorspace_fragment>
    }`,
    transparent:true, depthWrite:false,
  });
  const object=new THREE.Points(geometry,material);
  object.name='street-drive-tire-smoke';
  object.frustumCulled=false;
  object.renderOrder=2;
  return { object,position,alpha,radius,slots:new Array(capacity).fill(null),cursor:0 };
}

function exhaustBatch() {
  const geometry=new THREE.ConeGeometry(.08,.46,7);
  geometry.rotateX(Math.PI/2);
  const material=new THREE.MeshBasicMaterial({ color:'#ffc579', transparent:true, opacity:0,
    blending:THREE.AdditiveBlending,depthWrite:false, toneMapped:false });
  const object=new THREE.InstancedMesh(geometry,material,STREET_DRIVE_BUDGET.pipes);
  object.count=0;object.name='street-drive-exhaust-pop';object.frustumCulled=false;object.renderOrder=3;
  return { object,dummy:new THREE.Object3D() };
}

export function createStreetDriveEffects(scene) {
  let marks=null, smoke=null, exhaust=null;
  let time=0, gear=0, lastPop=-Infinity, fov=0, shake=0, smokeSince=-Infinity;
  let previousWheels=null, positionKey=null;
  let camera={ fov:0,shake:0 };
  const attach = batch => { scene?.add?.(batch.object); return batch; };
  const dispose = batch => {
    if(!batch) return;
    scene?.remove?.(batch.object);
    batch.object.geometry.dispose();
    batch.object.material.dispose();
    batch.object.dispose?.();
  };
  function clearResources() { dispose(marks);dispose(smoke);dispose(exhaust);marks=smoke=exhaust=null; }
  function reset() {
    clearResources();time=0;gear=0;lastPop=smokeSince=-Infinity;fov=shake=0;
    previousWheels=positionKey=null;camera={fov:0,shake:0};
  }

  function markBetween(a,b,width,slip) {
    const dx=b.x-a.x,dz=b.z-a.z,distance=Math.hypot(dx,dz);
    if(distance<.24 || distance>2.7) return;
    marks ||= attach(markBatch());
    const i=marks.cursor++ % marks.slots.length;
    const ox=-dz/distance*width*.5,oz=dx/distance*width*.5;
    marks.position.set([a.x+ox,a.y,a.z+oz,a.x-ox,a.y,a.z-oz,b.x+ox,b.y,b.z+oz,b.x-ox,b.y,b.z-oz],i*12);
    marks.slots[i]={ until:time+MARK_LIFETIME, alpha:.22+slip*.30 };
    marks.object.geometry.attributes.position.needsUpdate=true;
  }

  function smokeAt(wheel, slip, side) {
    smoke ||= attach(smokeBatch());
    smoke.slots[smoke.cursor++%smoke.slots.length] = {
      wheel,birth:time,drift:side*(.24+.35*slip), strength:.14+.14*slip,
    };
  }

  function animatePools() {
    if(marks) {
      let alive=0, changed=false;
      for(let i=0;i<marks.slots.length;i++) {
        const mark=marks.slots[i];
        if(!mark) continue;
        const remaining=clamp((mark.until-time)/1.7,0,1);
        if(remaining>0) alive++;
        else marks.slots[i]=null;
        const alpha=remaining*mark.alpha;
        if(Math.abs(alpha-marks.alpha[i*4])<1e-6) continue;
        marks.alpha.fill(alpha,i*4,i*4+4);
        changed=true;
      }
      marks.object.visible=alive>0;
      if(changed) marks.object.geometry.attributes.opacity.needsUpdate=true;
    }
    if(smoke) {
      let alive=0, changed=false;
      for(let i=0;i<smoke.slots.length;i++) {
        const puff=smoke.slots[i];
        if(!puff) continue;
        changed=true;
        const ratio=(time-puff.birth)/SMOKE_LIFETIME;
        if(ratio>=1) { smoke.alpha[i]=0; smoke.slots[i]=null; continue; }
        const {wheel}=puff;
        alive++;
        smoke.position.set([wheel.x+puff.drift*ratio,wheel.y+.15+.43*ratio,wheel.z+.17*ratio],i*3);
        smoke.alpha[i]=puff.strength*(1-ratio)**1.45;
        smoke.radius[i]=.20+.49*ratio;
      }
      smoke.object.visible=alive>0;
      if(changed) for(const attr of Object.values(smoke.object.geometry.attributes)) attr.needsUpdate=true;
    }
  }

  function update({ delta=0, state, config, groundY=0, sampleSurface=null, surface='asphalt', throttle=0,
    brake=0, drift=0, boost=0, active=false, enabled=false, mobileLow=false, reducedMotion=false,
    cameraShake=true, running=true } = {}) {
    const dt=clamp(finite(delta),0,.075);
    const speed=finite(state?.speed);
    const slip=amount(drift), boostWeight=amount(boost), load=amount(throttle);
    time+=dt;
    if(!active) {
      reset();
      return { audio:{ speed, running:false }, camera, shifted:false };
    }
    const speedRatio=clamp(Math.abs(speed)/Math.max(12,finite(config?.tuning?.maxSpeed,26)),0,1);
    const raceFeel=enabled && !reducedMotion;
    const extraFov=raceFeel ? speedRatio**1.65*1.4 + boostWeight*3.3 + slip*.5 : 0;
    const targetShake=raceFeel && cameraShake && !mobileLow
      ? speedRatio**2*.18 + boostWeight*.49 + slip*.28 : 0;
    fov=raceFeel?approach(fov,extraFov,7,dt):0;
    shake=targetShake>0?approach(shake,targetShake,9,dt):0;
    camera={fov,shake};

    const rev=streetEngineFrame({speed,throttle:load,boost:boostWeight,config,previousGear:gear});
    const shifted=Boolean(running && rev.upshift && time-lastPop>=.32);
    gear=rev.gear;
    const x=finite(state?.x),z=finite(state?.z),heading=finite(state?.heading);
    const jumped=positionKey && Math.hypot(x-positionKey.x,z-positionKey.z)>5;
    positionKey={x,z};
    const present=enabled && !mobileLow && !reducedMotion;
    if(jumped || !present) { clearResources();previousWheels=null; }
    if(jumped) lastPop=-Infinity;
    const canPop=enabled && shifted && !jumped;
    if(canPop) lastPop=time;
    if(present) {
      const width=Math.max(.5,finite(config?.dimensions?.width,1.9));
      const length=Math.max(1.5,finite(config?.dimensions?.length,4.4));
      const bike=width<1;
      const rear=-finite(config?.dimensions?.wheelbase,2.8)*.5;
      const drifting=slip>.24 && speed>5 && surface!=='gravel';
      // Sample tire contact only during a slide, not on every ordinary lane
      // tick. On sidewalks/bridges no mark bridges a broken surface.
      const wheels=drifting?(bike?[0]:[-1,1]).map(side=>{
        const p=localPoint(x,z,heading,side*width*.378,rear), road=sampleSurface?.(p.x,p.z);
        return {...p,y:finite(road,finite(groundY))+.024,onSurface:!sampleSurface||Number.isFinite(road)};
      }):null;
      if(drifting && previousWheels?.length===wheels.length) {
        let advanced=false;
        for(let i=0;i<wheels.length;i++) {
          const previous=previousWheels[i], next=wheels[i];
          if(!previous.onSurface || !next.onSurface || Math.abs(previous.y-next.y)>.18) {
            previousWheels[i]=next; continue;
          }
          if(Math.hypot(next.x-previous.x,next.z-previous.z)>=.24) {
            markBetween(previous,next,bike ? .087 : .16,slip);previousWheels[i]=next;advanced=true;
          }
        }
        if(advanced && time-smokeSince>.085) {
          smokeSince=time;
          wheels.forEach((wheel,i) => { if(wheel.onSurface) smokeAt(wheel,slip,bike ? .3 : i ? 1 : -1); });
        }
      } else previousWheels=drifting?wheels:null;
      animatePools();

      const flare=clamp(1-(time-lastPop)/POP_LIFETIME,0,1);
      if(flare>.01) {
        exhaust ||= attach(exhaustBatch());
        const tips=bike?[.26]:[-.32,.32];
        for(const [i,side] of tips.entries()) {
          const p=localPoint(x,z,heading,side*width,-length*.5-(.12+.12*flare));
          exhaust.dummy.position.set(p.x,finite(groundY)+(bike ? .38 : .27),p.z);
          exhaust.dummy.rotation.set(0,heading+Math.PI,0);
          exhaust.dummy.scale.setScalar(.46+.65*flare);
          exhaust.dummy.updateMatrix();
          exhaust.object.setMatrixAt(i,exhaust.dummy.matrix);
        }
        exhaust.object.count=tips.length;
        exhaust.object.visible=true;exhaust.object.material.opacity=flare*.73;
        exhaust.object.instanceMatrix.needsUpdate=true;
      } else if(exhaust) exhaust.object.visible=false;
    }
    return { audio:{ speed, rpm:rev.rpm, throttle:load, brake:amount(brake), slip, running, surface,
      exhaustPop:canPop, engineConfig:rev.engineConfig }, camera, shifted:canPop };
  }
  return {
    update, reset, dispose:reset,
    get camera() { return camera; },
  };
}
