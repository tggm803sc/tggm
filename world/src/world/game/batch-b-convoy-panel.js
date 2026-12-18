import { batchBConvoyGate, CONVOY_MISSIONS, CONVOY_ROUTES, startBatchBConvoy, stepBatchBConvoy } from '../batch-b-convoy.js';
import './batch-b-convoy.css';

const LANES = ['left', 'center', 'right'];
const routeById = (id) => CONVOY_ROUTES.find((route) => route.id === id);

function el(tag, text, style) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}

function button(label, action, disabled = false) {
  const node = el('button', label);
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', action);
  return node;
}

const city = [
  [0,52,36,110],[28,82,44,85],[62,34,34,140],[87,64,36,100],[112,91,27,55],
  [278,64,32,95],[300,38,39,135],[335,82,35,90],[362,43,40,140],
];
const laneX = [101,200,299];
const car = (className, x, y, color, scale) => `<g class="${className}" transform="translate(${x} ${y}) scale(${scale})"><path fill="#090916" opacity=".7" d="M-27 9h54l10 17h-74z"/><path fill="${color}" d="M-15-13h30l9 8 5 17H-29l5-17z"/><path fill="#c5e9ff" d="M-13-10h26l6 7h-38z"/><path fill="#181b29" d="M-21 3h42v6h-42z"/><path fill="#fff2ce" d="M-24 4h9v4h-9zM15 4h9v4h-9z"/></g>`;

function showRoad(node, run, steeringLane) {
  const gate = batchBConvoyGate(run);
  const route = routeById(run.routeId);
  const look = route?.look || 'street';
  const tone = look === 'deck' ? '#ffe190' : look === 'subway' ? '#68dbff' : '#ff83c8';
  const cabin = run.missionId === 'paparazzi' ? '#65e4ac' : '#dbaf58';
  const chaseY = 128 + Math.min(5, run.pressure) * 16;
  const steer = gate ? gate.lane : steeringLane;
  const markerX = [153,200,247][steer];
  const skyline = city.map(([x,y,w,h],i) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${i % 2 ? '#23233e' : '#171a2f'}"/><path stroke="${tone}" opacity=".5" stroke-dasharray="4 5" d="M${x+7} ${y+11}h${w-11}m-${w-11} 9h${w-11}"/></g>`).join('');
  const deck = `<path d="M0 40h400v15H0zM29 31h14v162H29zM352 31h14v162h-14z" fill="#3f3441"/><path d="M0 105h134m132 0h134" stroke="${tone}" stroke-width="4"/>`;
  const subway = `<path d="M0 166V75C0 34 70 13 200 13S400 34 400 75v91H278l-24-66a70 70 0 0 0-108 0l-24 66z" fill="#25253a"/><path d="M16 166V78C16 38 92 26 200 26s184 12 184 52v88" fill="none" stroke="#61c7e8" stroke-width="3" opacity=".7"/>`;
  node.dataset.look = look;
  node.innerHTML = `<svg viewBox="0 0 400 250" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="250" fill="#0f1220"/>
    <circle cx="266" cy="29" r="13" fill="#ddd0da" opacity=".6"/>
    ${look === 'street' ? skyline : look === 'deck' ? skyline + deck : subway}
    <path d="M163 98h74l171 152H-8z" fill="#343747"/>
    <path d="M164 98-7 250M236 98l171 152" fill="none" stroke="${tone}" stroke-width="3" opacity=".6"/>
    <path class="tgg-convoy-stripes" d="M187 106 130 250m83-144 57 144" stroke="#ccc4d4" stroke-width="2" stroke-dasharray="6 12"/>
    <ellipse cx="${markerX}" cy="154" rx="25" ry="7" fill="${tone}" opacity=".6"/>
    <path d="M${markerX-10} 147h20l-10-12z" fill="${tone}"/>
    ${car('tgg-convoy-camera-car', run.gate % 2 ? 117 : 283, chaseY, '#ee668f', .72)}
    ${car('tgg-convoy-vip', 200, 183, cabin, .82)}
    ${car('tgg-convoy-player', laneX[steeringLane], 223, '#79b2ff', 1.1)}
    ${look !== 'subway' ? '<g class="tgg-convoy-chopper" aria-hidden="true"><path fill="#fd9dc1" opacity=".12" d="M312 61 277 211h102L329 61z"/><path fill="#0b0e15" stroke="#eaa5c1" stroke-width="1.4" d="M302 55H287l-8-6-4 1 14 9h16l7 5h17l8-6-6-6h-17z"/><path stroke="#d6e4f5" stroke-width="2" d="M303 47h42m-21 0v6m-9 12h14"/></g>' : ''}
  </svg>`;
}

export function renderBatchBConvoy({ view, onComplete }) {
  const panel = el('section', null, 'w-phone-section tgg-convoy');
  panel.setAttribute('aria-label', 'TGG Convoy Desk');
  const done = view?.completed || {};
  let run = null;
  let steeringLane = 1;
  let receiptError = '';
  let motionPending = false;
  let renderNumber = 0;

  function render() {
    const serial = ++renderNumber;
    const mission = CONVOY_MISSIONS.find((m) => m.id === run?.missionId);
    const body = el('div', null, 'tgg-convoy-body');
    const header = el('header', null, 'tgg-convoy-head');
    header.append(el('p','ACT II  /  BACKLOT RUNS'),el('h3',mission?.title || 'Convoy Desk'));
    body.append(header);
    if (!run) {
      body.append(el('p','Two closed-course story missions. Your regular vehicle, world position and files stay put.'));
      for (const offer of CONVOY_MISSIONS) {
        const row = el('article', null, 'tgg-convoy-card');
        row.append(el('h4', offer.title),el('p', offer.client),el('p', offer.brief),
          el('p', done[offer.id] ? 'Delivered · reward filed' : `Career reward: ${offer.reward} credits`));
        row.append(button(done[offer.id] ? `${offer.title} delivered` : `Start ${offer.title}`, () => {
          run = startBatchBConvoy(offer.id);
          steeringLane = 1;
          receiptError = '';
          render();
          panel.querySelector('button')?.focus();
        }, !!done[offer.id]));
        body.append(row);
      }
    } else {
      const status = el('p',run.feedback,'tgg-convoy-feedback');
      status.setAttribute('role','status');
      body.append(el('p',`Leg ${run.chapter+1}/${mission.chapters} · Convoy ${run.integrity}/${mission.startingIntegrity} · Camera pressure ${run.pressure}/${mission.maxPressure}`),status);
      if (run.status === 'route') {
        const routes = el('div', null, 'tgg-convoy-routes');
        for (const route of CONVOY_ROUTES.filter((r) => !run.routes.includes(r.id))) {
          const row = el('article',null,'tgg-convoy-card');
          row.append(el('p',route.blurb),button(route.title, () => {
            const next = stepBatchBConvoy(run,{kind:'route',id:route.id});
            if (next === run) return;
            run = next;
            steeringLane = 1;
            render();
            panel.querySelector('.tgg-convoy-course')?.focus();
          }));
          routes.append(row);
        }
        body.append(routes);
      } else if (run.status === 'running') {
        const gate = batchBConvoyGate(run);
        const route = routeById(run.routeId);
        const course = el('div', null, 'tgg-convoy-course');
        course.tabIndex = 0;
        course.setAttribute('aria-label', 'Convoy driving controls');
        const road = el('div', null, 'tgg-convoy-road');
        road.setAttribute('role','img');
        road.setAttribute('aria-label', `${route.title} with your escort and rival camera vehicle`);
        showRoad(road,run,steeringLane);
        const heading = el('h4',route.title);
        const marker = el('p', `${gate.name} · ${LANES[gate.lane]} lane · ${gate.pace === 'steady' ? 'Steady pace' : 'Boost pace'}`,'tgg-convoy-marker');
        marker.dataset.lane = String(gate.lane);
        marker.dataset.pace = gate.pace;
        const position = el('p',`Your lane: ${LANES[steeringLane]}`, 'tgg-convoy-position');
        position.setAttribute('aria-live','polite');
        const steer = (direction) => {
          if (motionPending || serial !== renderNumber) return;
          steeringLane = Math.max(0,Math.min(2,Math.max(run.lane-1,Math.min(run.lane+1,steeringLane + direction))));
          showRoad(road,run,steeringLane);
          position.textContent = `Your lane: ${LANES[steeringLane]}`;
        };
        const drive = (pace) => {
          if (motionPending || serial !== renderNumber) return;
          const next = stepBatchBConvoy(run, { kind:'gate', lane:steeringLane, pace });
          if (next === run) return;
          const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
          const proceed = () => {
            motionPending = false;
            if (!panel.isConnected || serial !== renderNumber) return;
            run = next;
            steeringLane = run.lane;
            render();
            (panel.querySelector('.tgg-convoy-course') || panel.querySelector('button'))?.focus();
          };
          if (reduced) proceed();
          else {
            motionPending = true;
            road.classList.add(pace === 'boost' ? 'is-boost' : 'is-steady');
            setTimeout(proceed, pace === 'boost' ? 235 : 405);
          }
        };
        const controls = el('div',null,'tgg-convoy-controls');
        controls.append(button('Steer left',()=>steer(-1)),button('Steer right',()=>steer(1)),
          button('Drive steady',()=>drive('steady')),button('Boost',()=>drive('boost')));
        course.append(heading,road,marker,position,controls,
          el('p','Arrow keys steer. Down drives steady. Up boosts. Touch controls work too.','tgg-convoy-hint'));
        course.addEventListener('keydown',(event)=>{
          const fn = {ArrowLeft:()=>steer(-1),ArrowRight:()=>steer(1),
            ArrowDown:()=>drive('steady'),ArrowUp:()=>drive('boost')}[event.key];
          if (typeof fn !== 'function' || !event.key.startsWith('Arrow')) return;
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) fn();
        });
        body.append(course);
      } else if (run.status === 'finished') {
        body.append(button('File convoy receipt',()=>{
          const result = onComplete?.({missionId:run.missionId,actions:run.actions});
          if (result?.ok) {
            done[run.missionId] = result.completion;
            run = null;
          } else receiptError = result?.reason || 'No receipt filed. You can try again.';
          render();
        }));
        if (receiptError) body.append(el('p',receiptError));
      }
      body.append(button(run.status === 'failed' ? 'Back to Convoy Desk' : 'Leave this run',()=>{
        motionPending = false;
        run = null;
        receiptError = '';
        render();
      }));
    }
    panel.replaceChildren(body);
  }
  render();
  return panel;
}
