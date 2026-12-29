/**
 * TGG World HUD, phone, map, pause, dialogue and mission overlays.
 *
 * The HUD owns presentation only: gameplay state is passed in, and every
 * action (pause, save, continue, dashboard) is a callback owned by the session.
 */
import { h } from '../../ui/dom.js';
import { TRACKS } from './sequencer.js';
import { ICONS, PHONE_TABS, clockLabel, renderPhoneBody } from './phone-ui.js';
import { createFullscreenButton } from '../ui/fullscreen-button.js';
import '../ui/pause-2027.css';
import '../ui/hud-2027.css';
import '../ui/home-tv-remote.css';
import '../ui/radar-hud.css';
import '../ui/driving-corner-hud.css';
import '../ui/needs-hud.css';
import { createNeedsHud, showWorldTouchHud } from '../ui/console-hud.js';
import { radarViewport, radarDrivingData } from '../ui/radar-hud.js';
import { hudIsFreeRoam, promptInputPresentation, tutorialForControls } from '../ui/hud-context.js';
import '../ui/dialogue-2027.css';
import '../ui/market-checkout.css';
import '../ui/mission-2027.css';
import { enterFullscreen, isFullscreen, toggleFullscreen } from '../fullscreen.js';

const fmtMoney = (value) => `$${Math.max(0, Math.round(value)).toLocaleString('en-US')}`;

/**
 * A speaker's resting expression, used when a line does not author one. It is
 * presentation, not a simulation stat: the portrait ring and the label change
 * together, and a written line can always override it with `line.expression`.
 */
const EXPRESSION_BY_SPEAKER = Object.freeze({
  Mom: 'WARM',
  Dad: 'STEADY',
  Imani: 'DIRECT',
  Maya: 'GUARDED',
  Tariq: 'MEASURED',
  Zoe: 'BRIGHT',
  Ivy: 'ASSESSING',
  Crown: 'COOL',
  Player: 'OPEN',
  'Wild Kingdom': 'WONDER',
});

function fmtClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createHud({ root, touch = false, reducedMotion = false } = {}) {
  const state = {
    pauseOpen: false,
    phoneOpen: false,
    phone: null,
    phoneSection: 'home',
    phoneDetail: null,
    phoneDraft: '',
    phoneNote: null,
    dialogueOpen: false,
    completeOpen: false,
    touch: { x: 0, y: 0, interact: false, brake: false, active: false },
    handlers: {},
    stats: null,
    save: null,
    sceneInfo: null,
  };

  let touchRequested = touch;
  const finePointer = window.matchMedia?.('(pointer: fine)');
  const wideViewport = window.matchMedia?.('(min-width: 900px)');
  const displayQueries = [finePointer, wideViewport];
  const touchAllowed = () => showWorldTouchHud({
    requested: touchRequested,
    finePointer: finePointer?.matches,
    wideViewport: wideViewport?.matches ?? window.innerWidth >= 900,
    television: document.body?.dataset.worldDisplay === 'tv',
    controller: document.body?.classList.contains('w-controller'),
  });
  touch = touchAllowed();
  const hud = h('div', { class: touch ? 'w-hud w-hud--touch' : 'w-hud' });

  // Left: mission objectives.
  const missionTitle = h('strong', { class: 'w-objective-title', text: 'Ready' });
  const missionTimer = h('span', { class: 'w-objective-timer', text: '0:00' });
  const objectiveList = h('ul', { class: 'w-objective-list' });
  const objectives = h(
    'div',
    { class: 'w-objectives', 'data-roam': 'true' },
    h('div', { class: 'w-objective-head' }, missionTitle, missionTimer),
    objectiveList,
  );

  // Right: career stats.
  const statCash = h('strong', { class: 'w-stat-value', text: '$0' });
  const statRep = h('strong', { class: 'w-stat-value', text: '0' });
  const statName = h('span', { class: 'w-stat-name', text: 'Newcomer' });
  const statRank = h('span', { class: 'w-stat-rank', text: 'Unknown' });
  const stats = h(
    'div',
    { class: 'w-stats' },
    h('div', { class: 'w-stat-identity' }, statName, statRank),
    h('div', { class: 'w-stat' }, h('span', { text: 'CASH' }), statCash),
    h('div', { class: 'w-stat' }, h('span', { text: 'REP' }), statRep),
  );

  const needs = createNeedsHud();
  const careerRail = h('div', { class: 'w-career-hud-rail' }, stats, needs.element);

  // Bottom-left: minimap.
  const miniCanvas = h('canvas', { class: 'w-minimap', width: 360, height: 220, 'aria-label': 'District map' });
  const miniLabel = h('span', { class: 'w-minimap-label', text: 'THE RUNWAY' });
  const minimap = h('div', { class: 'w-minimap-wrap' }, miniCanvas, miniLabel);
  const driveSpeed = h('strong', { class:'w-drive-speed', text:'0' });
  const driveGear = h('span', { class:'w-drive-gear', text:'D' });
  const driveFuel = h('span', { class:'w-drive-fuel', text:'—' });
  const driveNitrousTime = h('span', {});
  const driveNitrousMeter = h('meter', { min:0, max:3, value:0, 'aria-label':'Nitrous seconds remaining' });
  const driveNitrous = h('span', { class:'w-drive-nitrous', hidden:true, title:'Nitrous time remaining' },
    driveNitrousTime, driveNitrousMeter);
  const driveTelemetry = h('div', { class:'w-drive-telemetry', role:'group', 'aria-label':'Driving instruments', hidden:true },
    h('div',{class:'w-drive-primary'},driveGear,driveSpeed,h('span',{class:'w-drive-unit',text:'MPH'})),
    h('div',{class:'w-drive-secondary'},driveFuel,driveNitrous));
  let drivingDataKey = '';

  function updateDrivingData(payload) {
    if(!payload){
      if(!driveTelemetry.hidden) driveTelemetry.hidden=true;
      return;
    }
    if(driveTelemetry.hidden) driveTelemetry.hidden=false;
    const {mph,fuelPct,reverse,boostSeconds,boostActive}=radarDrivingData(payload.speed,payload.fuel,payload.street);
    const gear=payload.pro?.gear;
    const key=[mph,fuelPct,reverse,boostSeconds,boostActive,gear].join('/');
    if(key===drivingDataKey)return;
    drivingDataKey=key;
    driveSpeed.textContent=String(mph);
    driveGear.textContent=reverse?'R':mph===0?'N':gear?String(gear):'D';
    driveFuel.textContent=fuelPct===null?'Fuel —':`Fuel ${fuelPct}%`;
    driveNitrous.hidden=boostSeconds===null;
    driveNitrousTime.textContent=boostSeconds===null?'':`N₂O ${boostSeconds.toFixed(1)}s`;
    driveNitrousMeter.max=Math.max(3,boostSeconds??0);
    driveNitrousMeter.value=boostSeconds??0;
    driveNitrous.dataset.active=String(boostActive);
  }

  let radioKey = '';
  const radioStation = h('strong', { class:'w-road-radio-station' });
  const radioTrack = h('span', { class:'w-road-radio-track' });
  const radioTicker = h('div', { class:'w-road-radio', role:'group',
    'aria-label':'World Radio now playing', hidden:true }, radioStation, radioTrack);
  function setRoadRadio(info) {
    const name = info?.station?.label;
    const title = info?.title || '';
    const current = Boolean(info?.listening && info.zone === 'car' && name);
    radioTicker.hidden = !current;
    if (!current) return;
    const key = name + '\n' + title;
    if (key === radioKey) return;
    radioKey = key;
    radioStation.textContent = name;
    radioTrack.textContent = title;
    radioTicker.title = name + (title ? ' · ' + title : '');
  }

  // One shared set of controls: the same prompt/listeners are moved when
  // driving, not duplicated or replaced with a passive copy.

  const promptLabel = h('span', { class: 'w-prompt-label', text: '' });
  const promptFill = h('span', { class: 'w-prompt-fill' });
  const promptHint = h('span', { class: 'w-prompt-hint', 'aria-hidden': 'true', text: touch ? 'ACT' : 'E' });
  const prompt = h(
    'button',
    {
      class: 'w-prompt hidden',
      type: 'button',
      'aria-label': 'Interact',
      onclick: () => state.handlers.promptTap?.(),
    },
    promptLabel,
    promptHint,
    h('span', { class: 'w-prompt-bar' }, promptFill),
  );
  const subtitleSpeaker = h('strong', { class: 'w-sub-speaker', text: '' });
  const subtitleLine = h('span', { class: 'w-sub-line', text: '' });
  const subtitles = h('div', { class: 'w-subtitles hidden', 'aria-live': 'polite' }, subtitleSpeaker, subtitleLine);
  const toast = h('div', { class: 'w-toast hidden', 'aria-live': 'polite' });
  const tutorial = h('div', { class: 'w-tutorial hidden' });
  let homeTvDial=null,homeTvPowerAction=null,homeTvStandAction=null,homeTvSpeechAction=null,homeTvAutoVoiceAction=null;
  const homeTvTitle=h('strong',{class:'w-tv-channel-title','aria-live':'polite'});
  const homeTvHint=h('small',{class:'w-tv-channel-hint'});
  const homeTvProgram=h('small',{class:'w-tv-channel-program'});
  const homeTvClock=h('small',{class:'w-tv-channel-clock'});
  const homeTvCaption=h('small',{class:'w-tv-channel-caption'});
  const homeTvVoiceStatus=h('small',{class:'w-tv-channel-voice',role:'status'});
  const homeTvGuideList=h('ol',{class:'w-tv-guide-list'});
  const homeTvGuide=h('details',{class:'w-tv-guide'},h('summary',{text:'Program guide'}),homeTvGuideList);
  const homeTvPower=h('button',{type:'button','aria-label':'TV remote power',text:'Power',onclick:()=>homeTvPowerAction?.()});
  const homeTvStand=h('button',{type:'button','aria-label':'Put remote down and stand',text:'Stand',onclick:()=>homeTvStandAction?.()});
  const homeTvSpeak=h('button',{type:'button','aria-label':'Speak TV caption with local voice',text:'Speak',onclick:()=>{
    const result=homeTvSpeechAction?.();if(result)homeTvVoiceStatus.textContent=result.status;
  }});
  const homeTvAuto=h('button',{type:'button','aria-label':'Toggle automatic local TV dialogue','aria-pressed':'false',text:'Auto off',hidden:true,onclick:()=>{const result=homeTvAutoVoiceAction?.();if(result)homeTvVoiceStatus.textContent=result.status;}});
  const homeTvPrevious=h('button',{type:'button','aria-label':'Previous TV channel',text:'‹ CH−',onclick:()=>homeTvDial?.(-1)});
  const homeTvNext=h('button',{type:'button','aria-label':'Next TV channel',text:'CH+ ›',onclick:()=>homeTvDial?.(1)});
  let homeTvGuideKey='',homeTvVoiceKey='',homeTvAutoStatusKey='';
  const homeTvRemote=h('div',{class:'w-home-tv-remote',role:'group','aria-label':'TGG TV channel remote',hidden:true},
    homeTvPrevious,h('div',{class:'w-tv-channel-status'},
      h('div',{class:'w-tv-program-info'},homeTvTitle,homeTvProgram,homeTvClock,homeTvCaption,homeTvHint),
      h('div',{class:'w-tv-remote-actions'},homeTvPower,homeTvStand,homeTvSpeak,homeTvAuto),homeTvVoiceStatus,homeTvGuide),homeTvNext);
  const center = h('div', { class: 'w-center-stack' }, tutorial, prompt, homeTvRemote, subtitles, toast);
  function syncTvPromptDock() {
    const docked=touch&&center.classList.contains('w-tv-prompt-active');
    prompt.classList.toggle('w-tv-prompt-docked',docked);
    if(docked&&prompt.parentNode!==hud)hud.append(prompt);
    else if(!docked&&prompt.parentNode===hud)center.insertBefore(prompt,homeTvRemote.parentNode===center?homeTvRemote:subtitles.parentNode===center?subtitles:null);
  }
  function syncHomeTvDock() {
    const docked=touch&&!homeTvRemote.hidden;
    hud.classList.toggle('w-tv-remote-docked',docked);
    if(docked&&homeTvRemote.parentNode!==hud)hud.append(homeTvRemote);
    else if(!docked&&homeTvRemote.parentNode!==center)center.insertBefore(homeTvRemote,subtitles.parentNode===center?subtitles:null);
    syncTvPromptDock();
  }
  function setHomeTvRemote(channel=null,onDial=null,{controller=false,onPower,onStand,onSpeak,onAutoVoice,autoVoice}={}){
    homeTvDial=channel?onDial:null;
    homeTvPowerAction=channel?.seated?onPower:null;homeTvStandAction=channel?.seated?onStand:null;
    homeTvSpeechAction=channel?.powered?onSpeak:null;
    homeTvAutoVoiceAction=channel?.powered&&channel.seated&&[4,5,6].includes(channel.channel)?onAutoVoice:null;
    homeTvRemote.hidden=!channel;
    syncHomeTvDock();
    if(!channel){homeTvGuide.open=false;homeTvVoiceStatus.textContent='';homeTvVoiceKey='';homeTvAutoStatusKey='';homeTvAuto.hidden=true;homeTvAuto.setAttribute('aria-pressed','false');return;}
    const powered=channel.powered!==false;
    homeTvPrevious.disabled=homeTvNext.disabled=!powered;
    homeTvPower.hidden=homeTvStand.hidden=!channel.seated;
    homeTvSpeak.hidden=!powered;homeTvGuide.hidden=!powered;homeTvAuto.hidden=!(powered&&channel.seated&&[4,5,6].includes(channel.channel));
    const autoOn=autoVoice?.enabled===true;
    if(homeTvAuto.getAttribute('aria-pressed')!==String(autoOn))homeTvAuto.setAttribute('aria-pressed',String(autoOn));
    const autoLabel=autoOn?'Auto on':'Auto off';if(homeTvAuto.textContent!==autoLabel)homeTvAuto.textContent=autoLabel;
    const title=powered?'CH '+channel.channel+' · '+channel.title:'TV OFF · remote held';
    const hint=powered?((controller?'D-pad ← / →':touch?'Select CH− / CH+':'[ / ] to tune')+(channel.manual?' · tuned':' · rotating')):'Power on from the sofa';
    if(homeTvTitle.textContent!==title)homeTvTitle.textContent=title;
    if(homeTvHint.textContent!==hint)homeTvHint.textContent=hint;
    const p=channel.program;
    const program=p?(p.score?p.program+' · '+p.score.homeScore+' : '+p.score.awayScore+' Q'+p.score.quarter:p.program):'';
    const clock=p?'GAME '+p.clock+' · FICTIONAL · Next: '+p.next:'';
    if(homeTvProgram.textContent!==program)homeTvProgram.textContent=program;
    if(homeTvClock.textContent!==clock)homeTvClock.textContent=clock;
    const caption=p?.dialogue?'Caption: '+p.dialogue:'';
    if(homeTvCaption.textContent!==caption)homeTvCaption.textContent=caption;
    const voiceKey=String(channel.channel);
    if(homeTvVoiceKey!==voiceKey){homeTvVoiceKey=voiceKey;homeTvVoiceStatus.textContent='';homeTvAutoStatusKey='';}
    const autoStatus=autoVoice?.status||'';if(autoStatus!==homeTvAutoStatusKey){homeTvAutoStatusKey=autoStatus;if(autoStatus!=='Auto voice off')homeTvVoiceStatus.textContent=autoStatus;else if(!autoOn)homeTvVoiceStatus.textContent='';}
    const powerText=powered?'Power off':'Power on';
    if(homeTvPower.textContent!==powerText)homeTvPower.textContent=powerText;
    const guide=Array.isArray(channel.guide)?channel.guide:[];
    const guideKey=guide.map(item=>item.title+'|'+item.program).join('\n');
    if(homeTvGuideKey!==guideKey){homeTvGuideKey=guideKey;homeTvGuideList.replaceChildren(...guide.map(item=>h('li',{text:'CH '+item.channel+' · '+item.title+' — '+item.program})));}
  }

  // Bottom-right controls.
  const phoneBadge = h('span', { class: 'w-badge hidden', text: '' });
  const phoneBtn = h(
    'button',
    { class: 'w-round-btn', type: 'button', title: 'Phone (P)', 'aria-label': 'Phone', onclick: () => togglePhone() },
    h('span', { text: '☎' }),
    phoneBadge,
  );
  const pauseBtn = h('button', { class: 'w-round-btn', type: 'button', title: 'Pause (Escape)', 'aria-label': 'Pause', text: '⏸', onclick: () => setPaused(true) });
  const drivingViewBtn = h('button', {
    class: 'w-round-btn w-driving-view-btn hidden',
    type: 'button',
    text: 'FULL VIEW',
    title: 'Expand the driving camera with corner readouts',
    'aria-label': 'Enter full-screen driving camera view',
    'aria-pressed': 'false',
    onclick: () => setDrivingView(!drivingView),
  });
  const decorateBtn = h('button', {
    class: 'w-decorate-house hidden', type: 'button', text: 'Build / Buy',
    'aria-label': 'Decorate House: Build / Buy', title: 'TGG Build / Buy (B)',
    onclick: () => state.handlers.decorateHouse?.(),
  });
  const hudButtons = h('div', { class: 'w-hud-buttons' }, drivingViewBtn, phoneBtn, pauseBtn);
  const horizonSpeed = h('strong', { class: 'w-portrait-horizon-speed' });
  const horizonGear = h('strong', { class: 'w-portrait-horizon-gear' });
  const horizonFuel = h('strong', {});
  const portraitHorizon = h('div', { class: 'w-portrait-horizon', role: 'group', 'aria-label': 'Horizon driving instruments' },
    h('span', {}, horizonSpeed, h('small', { text: 'MPH' })),
    h('span', {}, horizonGear, h('small', { text: 'GEAR' })),
    h('span', {}, horizonFuel, h('small', { text: 'FUEL' })),
  );
  portraitHorizon.hidden = true;
  let portraitInstrumentKey = '';

  // Touch controls.
  const stickKnob = h('span', { class: 'w-stick-knob' });
  const stick = h('div', { class: 'w-stick', 'aria-label': 'Movement stick' }, h('span', { class: 'w-stick-ring' }), stickKnob);
  const interactBtn = h('button', { class: 'w-touch-btn interact', type: 'button', text: 'ACT' });
  const brakeBtn = h('button', { class: 'w-touch-btn brake', type: 'button', text: 'BRAKE' });
  // A held throttle for touch driving. The session samples the same stick
  // vector the joystick writes (`touch.y` is negative for forward), so the
  // pedal is a second pointer that holds that axis down: hold GAS with the
  // right thumb and steer with the left, instead of having to push the stick
  // past its deadzone and hold it there to keep moving.
  const gasBtn = h('button', {
    class: 'w-touch-btn gas hidden',
    type: 'button',
    text: 'GAS',
    title: 'Hold to accelerate',
    'aria-label': 'Hold to accelerate',
  });
  const proBoostBtn = h('button', { class:'w-touch-btn w-pro-boost hidden', type:'button',
    text:'N₂O', title:'Hold to boost, tap while parked to purge', 'aria-label':'Nitrous boost or purge' });
  const cameraBtn = h('button', {
    class: 'w-touch-btn camera hidden',
    type: 'button',
    text: 'CAM',
    title: 'Change vehicle camera (C)',
    'aria-label': 'Change vehicle camera',
    onclick: () => state.handlers.camera?.(),
  });
  const centerCabinBtn = h('button', { class:'w-touch-btn cabin-center hidden', type:'button',
    text:'CENTER', title:'Face forward in the cabin (Home)', 'aria-label':'Center cabin look',
    onclick: () => state.handlers.centerCabinLook?.() });
  const touchLayer = h(
    'div',
    { class: 'w-touch-controls', hidden: !touch },
    h('div', { class: 'w-touch-left' }, stick),
    h('div', { class: 'w-touch-right' }, gasBtn, brakeBtn, interactBtn, cameraBtn, proBoostBtn, centerCabinBtn),
  );

  const cabinBadge=h('button',{class:'w-cabin-ride',type:'button',hidden:true,
    onclick:()=>state.handlers.promptTap?.()});
  const fiberBadge = h('span', { class: 'w-spectrum-status', role: 'status', hidden: true,
    text: 'TGG Spectrum Wi-Fi · 3× uploads' });
  const roadRail = side => h('div', {class:'w-road-corner w-road-' + side});
  const roadTL = roadRail('tl'), roadTR = roadRail('tr'), roadBL = roadRail('bl'), roadBR = roadRail('br');
  const roadCorners = h('div', {class:'w-road-corners', hidden:true}, roadTL, roadTR, roadBL, roadBR);
  const adrenalineTitle=h('strong', {class:'w-adrenaline-title'});
  const adrenalineDetail=h('span', {class:'w-adrenaline-detail'});
  const adrenalineLine=h('span', {class:'w-adrenaline-line',role:'status'});
  const adrenaline=h('div', {class:'w-adrenaline',hidden:true},
    adrenalineTitle,adrenalineDetail,adrenalineLine);
  function setAdrenalineReadout(readout=null) {
    adrenaline.hidden=!readout;
    if(!readout)return;
    const {title='',detail='',notice='',heat=0}=readout;
    if(adrenalineTitle.textContent!==title)adrenalineTitle.textContent=title;
    if(adrenalineDetail.textContent!==detail)adrenalineDetail.textContent=detail;
    if(adrenalineLine.textContent!==notice)adrenalineLine.textContent=notice;
    if(adrenaline.dataset.heat!==String(heat))adrenaline.dataset.heat=String(heat);
  }
  const footNodes = [objectives, careerRail, minimap, center, hudButtons, decorateBtn, portraitHorizon, driveTelemetry, fiberBadge];
  let cornerDriving = false;
  function setCornerDriving(active) {
    if (active === cornerDriving) return;
    cornerDriving = active;
    hud.classList.toggle('w-hud--road-corners', active);
    roadCorners.hidden = !active;
    if (active) {
      roadTL.append(adrenaline, objectives, radioTicker, tutorial, toast, subtitles);
      roadTR.append(hudButtons, prompt);
      roadBL.append(minimap);
      roadBR.append(portraitHorizon, driveTelemetry);
    } else {
      center.append(tutorial, prompt, subtitles, toast);
      for (const node of footNodes) hud.insertBefore(node, roadCorners);
      radioTicker.hidden = true;
      setAdrenalineReadout();
    }
  }
  hud.append(...footNodes, roadCorners);
  hud.appendChild(touchLayer);
  hud.appendChild(cabinBadge);
  root.appendChild(hud);

  // Overlays live outside the HUD layer so pointer events stay simple.
  const overlayHost = h('div', { class: 'w-overlay-host' });
  root.appendChild(overlayHost);

  // Pause overlay.
  const fullscreenButton = createFullscreenButton();
  const pauseName = h('strong', { class: 'tgg-pause-player-name', text: 'Newcomer' });
  const pauseRole = h('span', { class: 'tgg-pause-player-role', text: 'Freelance · LV 1' });
  const pauseMonogram = h('span', { class: 'tgg-pause-monogram', text: 'T' });
  const pauseCash = h('b', { text: '$0' });
  const pauseRep = h('b', { text: '0' });
  const pauseLevel = h('b', { text: 'LV 1' });
  const pauseMission = h('strong', { text: 'Free roam' });
  const pauseObjective = h('span', { text: 'Nothing pinned. The city is yours.' });
  const pauseResume = h('button', {
    class: 'tgg-pause-item is-primary',
    type: 'button',
    onclick: () => setPaused(false),
  }, h('span', { class: 'tgg-pause-index', text: '01' }), h('span', { class: 'tgg-pause-copy' }, h('strong', { text: 'Resume' }), h('span', { class: 'tgg-pause-sub', text: 'Back to the street' })), h('span', { class: 'tgg-pause-badge', text: 'ESC' }));

  // Phone tabs are real in-game surfaces: Map, Profile, Jobs and Garage already
  // exist, so the pause menu opens them instead of duplicating their data or
  // leaving a row that does nothing. `openPhoneTab` is defined below; it closes
  // the pause menu, guards an open dialogue and sets the tab.
  const pauseItem = (index, label, sub, onclick, { badge = '', disabled = false, danger = false } = {}) => h(
    'button',
    {
      class: `tgg-pause-item${disabled ? ' is-soon' : ''}${danger ? ' is-danger' : ''}`,
      type: 'button',
      disabled,
      'aria-disabled': disabled ? 'true' : 'false',
      onclick: disabled ? null : onclick,
    },
    h('span', { class: 'tgg-pause-index', text: index }),
    h('span', { class: 'tgg-pause-copy' }, h('strong', { text: label }), h('span', { class: 'tgg-pause-sub', text: sub })),
    badge ? h('span', { class: 'tgg-pause-badge', text: badge }) : null,
  );
  const pauseAction = (label, onclick, { wide = false } = {}) => h('button', {
    class: `tgg-pause-action${wide ? ' is-wide' : ''}`,
    type: 'button',
    text: label,
    onclick,
  });

  const pauseOverlay = h(
    'div',
    {
      class: 'w-overlay w-pause',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Paused',
      hidden: true,
    },
    h(
      'div',
      { class: 'tgg-pause-panel' },
      h(
        'header',
        { class: 'tgg-pause-top' },
        h('span', { class: 'tgg-pause-brand' }, 'TGG WORLD ', h('em', { text: '2027' })),
        h('span', { class: 'tgg-pause-live', text: 'LIVE SESSION' }),
        h('span', { class: 'tgg-pause-top-spacer' }),
        h('span', { class: 'tgg-pause-esc', text: 'ESC · RESUME' }),
      ),
      h(
        'div',
        { class: 'tgg-pause-grid' },
        h(
          'section',
          { class: 'tgg-pause-left' },
          h('span', { class: 'tgg-pause-eyebrow', text: 'GAME PAUSED' }),
          h('h2', { class: 'tgg-pause-title' }, 'PAUSED', h('span', { text: '.' })),
          h('p', {
            class: 'tgg-pause-lede',
            text: 'The city waits. Your career, your cars and this exact moment are held where you left them.',
          }),
          h(
            'nav',
            { class: 'tgg-pause-nav', 'aria-label': 'Pause menu' },
            h('span', { class: 'tgg-pause-group', text: 'PLAY' }),
            pauseResume,
            pauseItem('02', 'Continue story', 'Pick up the next written scene', () => call('continueStory')),
            pauseItem('03', 'World map', 'The district, the corridor and the Atlas', () => call('map')),
            h('span', { class: 'tgg-pause-group', text: 'LIFE' }),
            pauseItem('04', 'Character', 'Profile and appearance', () => openPhoneTab('profile')),
            pauseItem('05', 'Career', 'Seven tracks and the rank ladder', () => call('career')),
            pauseItem('06', 'Inventory', 'Garage, gear and masters', () => call('inventory')),
            pauseItem('07', 'Vehicles', 'Your garage and active ride', () => call('garage')),
            pauseItem('08', 'Properties', 'Homes, rooms and holdings', () => call('properties')),
            h('span', { class: 'tgg-pause-group', text: 'SYSTEM' }),
            pauseItem('09', 'Settings', 'Display, audio and accessibility', () => call('settings')),
            pauseItem('10', 'Photo mode', 'Freeze the frame, choose a look, save a shot', () => call('photo'), { badge: 'PHOTO' }),
            pauseItem('QA', 'TGG Playtest', 'Record and review a beta report', () => call('playtest'), { badge: 'F9' }),
            pauseItem('11', 'Save career', 'Write progress to this device', () => { setPaused(false); call('save'); }, { badge: 'SAVE' }),
            pauseItem('12', 'Mission recovery', 'Unstuck, leave the house or free roam', () => call('unstuck')),
            h('span', { class: 'tgg-pause-group', text: 'SAVE & EXIT' }),
            pauseItem('13', 'Main menu', 'Save first; this career stays loaded', () => call('menu'), { badge: 'EXIT', danger: true }),
          ),
        ),
        h(
          'aside',
          { class: 'tgg-pause-card' },
          h('span', { class: 'tgg-pause-card-label', text: 'LIVE SESSION' }),
          h('div', { class: 'tgg-pause-player' }, pauseMonogram, h('div', {}, pauseName, pauseRole)),
          h(
            'div',
            { class: 'tgg-pause-stats' },
            h('div', { class: 'tgg-pause-stat' }, h('em', { text: 'CASH' }), pauseCash),
            h('div', { class: 'tgg-pause-stat' }, h('em', { text: 'REP' }), pauseRep),
            h('div', { class: 'tgg-pause-stat' }, h('em', { text: 'LEVEL' }), pauseLevel),
          ),
          h('div', { class: 'tgg-pause-objective' }, pauseMission, pauseObjective),
          h('span', { class: 'tgg-pause-card-label', text: 'WORLD' }),
          h(
            'div',
            { class: 'tgg-pause-actions' },
            pauseAction('Phone', () => openPhoneTab('home')),
            pauseAction('Life & World', () => call('life')),
            pauseAction('Atlas of Echoes', () => call('atlas')),
            pauseAction('Studio 808', () => call('studio')),
            pauseAction('Production', () => call('dashboard')),
            pauseAction('Photo mode', () => call('photo')),
            fullscreenButton,
          ),
          h('span', { class: 'tgg-pause-card-label', text: 'RECOVERY' }),
          h(
            'div',
            { class: 'tgg-pause-actions' },
            pauseAction("Unstuck player", () => call('unstuck')),
            pauseAction("Leave Parents' House", () => call('leaveParentsHouse')),
            pauseAction('Skip Moving Day', () => call('skipMovingDay')),
            pauseAction('Enter free roam', () => call('freeRoam')),
          ),
        ),
      ),
      h(
        'footer',
        { class: 'tgg-pause-foot' },
        h('span', { text: 'Progress saves when you complete a mission or press Save career.' }),
        h('span', { text: 'TGG WORLD 2027 · Meridian' }),
      ),
    ),
  );
  overlayHost.appendChild(pauseOverlay);

  let pauseReturnFocus = null;

  /**
   * Refresh the contextual column from the running session. The HUD already owns
   * the save, the mission title and the objective list, so the pause menu reads
   * them instead of keeping a second copy that could disagree.
   */
  function refreshPause() {
    const save = state.save;
    const name = save?.profile?.name || 'Newcomer';
    const level = save?.progress?.level || 1;
    pauseName.textContent = name;
    pauseMonogram.textContent = (String(name).trim()[0] || 'T').toUpperCase();
    pauseRole.textContent = `${save?.profile?.careerLabel || 'Freelance'} · ${save?.profile?.rank || rankFor(level)} · LV ${level}`;
    pauseCash.textContent = fmtMoney(save?.profile?.cash || 0);
    pauseRep.textContent = String(save?.profile?.reputation || 0);
    pauseLevel.textContent = `LV ${level}`;
    pauseMission.textContent = missionTitle.textContent?.trim() || 'Free roam';
    const active = objectiveList.querySelector('.w-objective.active span:last-child')?.textContent?.trim();
    pauseObjective.textContent = active || 'Nothing pinned. The city is yours.';
  }

  // Keep keyboard travel inside the overlay while it is open, so Tab cannot
  // walk onto the live HUD behind the glass.
  pauseOverlay.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = [...pauseOverlay.querySelectorAll('button:not(:disabled)')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // Phone overlay.
  const phoneHost = h('div', { class: 'w-phone-body' });
  const phoneTime = h('span', { class: 'w-phone-time', text: '11:48' });
  const phoneUnread = h('span', { class: 'w-phone-unread hidden', text: '' });
  const phoneOverlay = h(
    'div',
    { class: 'w-overlay w-phone', role: 'dialog', 'aria-label': 'Phone', hidden: true },
    h(
      'div',
      { class: 'w-phone-shell' },
      h(
        'div',
        { class: 'w-phone-head' },
        h('span', { class: 'w-phone-notch' }),
        phoneTime,
        h('span', { class: 'w-phone-carrier', text: 'TGG · MERIDIAN LTE' }),
        phoneUnread,
        h('button', { class: 'w-icon-btn w-phone-homekey', type: 'button', 'aria-label': 'Phone home', title: 'Phone home', text: '⌂', onclick: () => renderPhone('home') }),
        h('button', { class: 'w-icon-btn w-phone-close', type: 'button', 'aria-label': 'Close phone', title: 'Close phone', text: '✕', onclick: () => togglePhone(false) }),
      ),
      phoneHost,
    ),
  );
  overlayHost.appendChild(phoneOverlay);

  // Dialogue overlay.
  const dialogueSpeaker = h('strong', { class: 'w-dialogue-speaker', text: '' });
  const dialogueLine = h('p', { class: 'w-dialogue-line', text: '' });
  const dialogueChoices = h('div', { class: 'w-dialogue-choices' });
  const checkoutWallet = h('span', { class: 'w-checkout-wallet', hidden: true });
  const dialogueNext = h('button', { class: 'w-btn primary', type: 'button', text: 'Continue ▸', onclick: () => advanceDialogue() });
  const dialoguePortrait = h('span', { class: 'w-dialogue-portrait', text: 'T' });
  const dialogueBeat = h('span', { class: 'w-dialogue-beat', text: '01 / 01' });
  const dialogueRole = h('span', { class: 'w-dialogue-role', text: 'IN CONVERSATION' });
  const dialogueExpression = h('span', { class: 'w-dialogue-expression', text: 'NEUTRAL' });
  const dialogueBox = h(
    'div',
    { class: 'w-dialogue-box' },
    h('div', { class: 'w-dialogue-bar top', 'aria-hidden': 'true' }),
    h(
      'div',
      { class: 'w-dialogue-stage' },
      h('div', { class: 'w-dialogue-ident' }, dialoguePortrait, h('div', { class: 'w-dialogue-name' }, dialogueSpeaker, h('div', { class: 'w-dialogue-meta' }, dialogueRole, dialogueExpression))),
      h('div', { class: 'w-dialogue-copy' }, dialogueLine, checkoutWallet),
      dialogueChoices,
      h('div', { class: 'w-dialogue-foot' }, dialogueBeat, dialogueNext),
    ),
    h('div', { class: 'w-dialogue-bar bottom', 'aria-hidden': 'true' }),
  );
  const dialogueOverlay = h(
    'div',
    { class: 'w-overlay w-dialogue', role: 'dialog', 'aria-label': 'Conversation', hidden: true },
    dialogueBox,
  );
  overlayHost.appendChild(dialogueOverlay);
  const dialogueStage = dialogueBox.querySelector('.w-dialogue-stage');

  /**
   * Lift the touch pad over the dialogue card by the card's real height.
   *
   * The card grows with every extra line and with a branch's choice list, so a
   * fixed gap that fits a one-line line leaves the stick and the brake/act
   * buttons underneath a three-line one. The height is measured from the card
   * itself and published as a custom property; the CSS keeps its old floor for
   * browsers without ResizeObserver.
   */
  function measureDialogueClearance() {
    if (typeof window === 'undefined' || !dialogueStage?.getBoundingClientRect) return;
    const rect = dialogueStage.getBoundingClientRect();
    const height = window.innerHeight || 0;
    if (!rect.height || !height) {
      root.style.removeProperty('--w-dialogue-clearance');
      return;
    }
    // A card taller than the screen must not push the pad off the top: keep a
    // thumb-sized strip of controls on screen.
    const clearance = Math.min(Math.round(height - rect.top), Math.max(0, height - 240));
    root.style.setProperty('--w-dialogue-clearance', `${Math.max(0, clearance)}px`);
  }

  if (typeof ResizeObserver === 'function' && dialogueStage) {
    new ResizeObserver(() => measureDialogueClearance()).observe(dialogueStage);
  }
  if (typeof window !== 'undefined') window.addEventListener('resize', measureDialogueClearance);

  // Mission complete overlay.
  const completeHost = h('div', { class: 'w-complete-body' });
  const completeOverlay = h(
    'div',
    { class: 'w-overlay w-complete', role: 'dialog', 'aria-label': 'Mission complete', hidden: true },
    h('div', { class: 'w-modal w-complete-card' }, completeHost),
  );
  overlayHost.appendChild(completeOverlay);

  // Paused display.
  let paused = false;
  let toastTimer = null;
  let subtitleTimer = null;
  let dialoguePresentation = null;
  let dialogueQueue = [];
  let dialogueIndex = 0;
  let dialogueResolve = null;
  let dialogueChoice = null;
  let dialogueReceipt=false;
  let dialogueBranch = null;
  let checkoutFocus = null;

  let drivingView = false;

  function setDrivingView(value, { syncFullscreen = true } = {}) {
    const next = !!value;
    if (next === drivingView) return drivingView;
    drivingView = next;
    root.classList.toggle('w-driving-view', drivingView);
    state.handlers.drivingView?.(drivingView);
    drivingViewBtn.textContent = drivingView ? 'EXIT VIEW' : 'FULL VIEW';
    drivingViewBtn.setAttribute('aria-pressed', drivingView ? 'true' : 'false');
    drivingViewBtn.setAttribute('aria-label', drivingView ? 'Exit full-screen driving camera view' : 'Enter full-screen driving camera view');
    if (syncFullscreen) {
      if (drivingView && !isFullscreen()) {
        // The CSS camera view remains available if the browser blocks fullscreen.
        enterFullscreen(document.documentElement).then((result) => {
          if (!result.ok && drivingView) showToast('Full camera view is active. Browser full screen was blocked.', 3.5);
        });
      } else if (!drivingView && isFullscreen()) {
        toggleFullscreen(document.documentElement);
      }
    }
    return drivingView;
  }

  function onFullscreenChange() {
    // Escape / browser chrome exits both the browser fullscreen and the
    // immersive HUD state, so the player is never trapped in a hidden HUD.
    if (!isFullscreen() && drivingView) setDrivingView(false, { syncFullscreen: false });
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  // Full panels opened from the pause menu (inventory, career, map, settings)
  // close by restoring pause. Hide the pause overlay first, but keep the paused
  // state so the world stays frozen; otherwise the panel opens underneath the
  // pause layer and cannot be clicked.
  const PAUSE_PANELS = new Set(['map', 'inventory', 'garage', 'properties', 'career', 'settings', 'atlas', 'studio', 'life', 'production']);
  function call(name, payload) {
    if (paused && PAUSE_PANELS.has(name)) pauseOverlay.hidden = true;
    state.handlers[name]?.(payload);
  }

  function setPaused(value) {
    if (state.dialogueOpen || state.completeOpen) return;
    paused = !!value;
    state.pauseOpen = paused;
    pauseOverlay.hidden = !paused;
    hud.classList.toggle('paused', paused);
    if (paused) {
      refreshPause();
      pauseReturnFocus = typeof document !== 'undefined' ? document.activeElement : null;
      call('pause');
      // Focus the first action after the overlay is visible, so the menu is
      // usable from a controller/keyboard without hunting for it first.
      const focusResume = () => {
        if (paused) pauseResume.focus();
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focusResume);
      else setTimeout(focusResume, 0);
    } else {
      call('resume');
      // Hand focus back to whatever the player was using before the pause.
      pauseReturnFocus?.focus?.();
      pauseReturnFocus = null;
    }
  }

  function setStats(summary) {
    state.stats = summary;
    if (!summary) return;
    statCash.textContent = fmtMoney(summary.cash);
    statRep.textContent = String(summary.reputation || 0);
    statName.textContent = summary.name || 'Newcomer';
    statRank.textContent = `${summary.rank || 'Unknown'} · LV ${summary.level || 1}`;
    stats.title = summary.career ? `${summary.career} · ${statRank.textContent}` : statRank.textContent;
  }

  function setMission(mission, run) {
    objectives.dataset.roam = String(hudIsFreeRoam(mission));
    missionTitle.textContent = mission ? mission.title : 'Free roam';
    const list = run?.steps
      ? run.steps.map((step, index) => ({
          id: step.objectiveId,
          label: step.label,
          detail: step.detail,
          state: index < run.stepIndex ? 'done' : index === run.stepIndex ? 'active' : 'locked',
        }))
      : mission?.objectives?.map((objective, index) => ({
          id: objective.id,
          label: objective.label,
          detail: objective.detail,
          state: index === 0 ? 'active' : 'locked',
        })) || [];
    objectiveList.innerHTML = '';
    list.forEach((entry) => {
      objectiveList.appendChild(
        h(
          'li',
          { class: `w-objective ${entry.state}`, title: entry.detail || '' },
          h('span', { class: 'w-objective-mark', text: entry.state === 'done' ? '✓' : entry.state === 'active' ? '▸' : '·' }),
          h('span', { text: entry.label }),
        ),
      );
    });
  }

  function setTimer(seconds, par = 0) {
    missionTimer.textContent = fmtClock(seconds);
    missionTimer.classList.toggle('over', par > 0 && seconds > par);
  }

  function setPrompt(text, progress = null, controller = null) {
    center.classList.toggle('w-tv-prompt-active',typeof text==='string'&&/\bswitch (?:on|off) the TV\b/i.test(text));
    syncTvPromptDock();
    if (!text) {
      prompt.classList.add('hidden');
      promptFill.style.width = '0%';
      // Clear the copy as well as the box. The element was left holding
      // "Hold E to hand the master over" after the run completed: hidden, but
      // still the last thing anything reading the DOM sees, and it reappears
      // if a later frame shows the prompt again before writing a new label.
      promptLabel.textContent = '';
      prompt.querySelector('.w-prompt-bar')?.classList.remove('show');
      return;
    }
    prompt.classList.remove('hidden');
    const { kind, label, hint } = promptInputPresentation(text, progress, { controller, touch });
    if (promptLabel.textContent !== label || prompt.dataset.kind !== kind) {
      promptLabel.textContent = label;
      prompt.dataset.kind = kind;
      prompt.setAttribute('aria-label', label);
      prompt.tabIndex = kind === 'guide' ? -1 : 0;
    }
    if (promptHint.textContent !== hint) promptHint.textContent = hint;
    if (promptHint.hidden !== !hint) promptHint.hidden = !hint;
    promptFill.style.width = `${Math.round((progress || 0) * 100)}%`;
    prompt.querySelector('.w-prompt-bar').classList.toggle('show', progress != null);
  }

  function showSubtitle(speaker, line, duration = 4, {cinematic=false}={}) {
    if (!state.save?.settings?.subtitles && state.save) return;
    subtitleSpeaker.textContent = speaker || '';
    subtitleSpeaker.classList.toggle('hidden', !speaker);
    subtitleLine.textContent = line;
    subtitles.classList.toggle('w-subtitles--cinematic',cinematic);
    subtitles.classList.remove('hidden');
    if (subtitleTimer) clearTimeout(subtitleTimer);
    // The live dialogue camera owns this card's lifetime. A wall-clock timer
    // could hide text before a slow renderer has presented the second shot.
    subtitleTimer = cinematic ? null : setTimeout(() => subtitles.classList.add('hidden'), duration * 1000);
  }

  function hideSubtitle({ cinematicOnly = false } = {}) {
    if (cinematicOnly && !subtitles.classList.contains('w-subtitles--cinematic')) return;
    if (subtitleTimer) clearTimeout(subtitleTimer);
    subtitleTimer = null;
    subtitles.classList.add('hidden');
  }

  function showToast(text, seconds = 3.2) {
    toast.textContent = text;
    toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), seconds * 1000);
  }

  function showTutorial(text, seconds = 6) {
    if (!text) {
      tutorial.classList.add('hidden');
      return;
    }
    tutorial.textContent = tutorialForControls(text, touch);
    tutorial.classList.remove('hidden');
    clearTimeout(tutorial.dataset.timer);
    tutorial.dataset.timer = String(
      setTimeout(() => tutorial.classList.add('hidden'), seconds * 1000),
    );
  }

  function openPhoneTab(tab) {
    if (state.dialogueOpen || state.completeOpen) return;
    setPaused(false);
    state.phoneSection = tab || 'home';
    togglePhone(true, tab || 'home');
  }

  function togglePhone(force, tab = state.phoneSection || 'home') {
    const next = typeof force === 'boolean' ? force : !state.phoneOpen;
    state.phoneOpen = next;
    phoneOverlay.hidden = !next;
    hud.classList.toggle('phone-open', next);
    phoneOverlay.classList.toggle('open', next);
    if (next) {
      state.phoneDetail = null;
      state.phoneNote = null;
      renderPhone(tab);
      state.handlers.phoneOpen?.();
    } else {
      state.handlers.phoneClose?.();
      if (typeof document !== 'undefined' && document.activeElement?.blur) document.activeElement.blur();
    }
    return next;
  }

  function phoneAct(action, payload = {}) {
    if (action === 'openApp') {
      state.phoneDetail = null;
      state.phoneNote = null;
      state.phoneDraft = '';
      return renderPhone(payload.id || 'home');
    }
    if (action === 'openThread') {
      state.phoneDetail = { threadId: payload.contactId };
      state.phoneDraft = '';
      state.phoneNote = null;
      state.handlers.phoneRead?.(payload.contactId);
      return renderPhone('messages');
    }
    if (action === 'closeThread') {
      state.phoneDetail = null;
      state.phoneDraft = '';
      return renderPhone('messages');
    }
    if (action === 'openContact') {
      state.phoneDetail = { contactId: payload.contactId };
      return renderPhone('contacts');
    }
    if (action === 'closeContact') {
      state.phoneDetail = null;
      return renderPhone('contacts');
    }
    if (action === 'draft') {
      state.phoneDraft = payload.text;
      return undefined;
    }
    return state.handlers.phoneAction?.(action, payload);
  }

  function phoneNav(pointId) {
    const handled = state.handlers.phoneNav?.(pointId);
    if (handled !== false) renderPhone();
  }

  function renderPhone(tab = state.phoneSection || 'home') {
    state.phoneSection = tab;
    phoneHost.innerHTML = '';
    const data = state.phone;
    if (data) {
      phoneTime.textContent = clockLabel(data.hour);
      phoneUnread.textContent = data.unread.total ? String(data.unread.total) : '';
      phoneUnread.classList.toggle('hidden', !data.unread.total);
    }
    const rail = h(
      'div',
      { class: 'w-phone-rail', role: 'tablist', 'aria-label': 'Phone sections' },
      ...PHONE_TABS.map((entry) =>
        h(
          'button',
          {
            class: `w-phone-tab ${entry.id === tab ? 'active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': entry.id === tab ? 'true' : 'false',
            onclick: () => {
              state.phoneDetail = null;
              state.phoneNote = null;
              renderPhone(entry.id);
            },
          },
          h('span', { class: 'w-tab-icon', text: ICONS[entry.id] }),
          h('span', { class: 'w-tab-label', text: entry.label }),
          (entry.id === 'messages' && data?.unread.messages) || (entry.id === 'alerts' && data?.unread.alerts)
            ? h('span', {
                class: 'w-tab-badge',
                text: String(entry.id === 'messages' ? data.unread.messages : data.unread.alerts),
              })
            : null,
        ),
      ),
    );
    const body = data
      ? renderPhoneBody({
          section: tab,
          data,
          act: phoneAct,
          nav: phoneNav,
          state: { detail: state.phoneDetail, draft: state.phoneDraft, ...(state.phoneNote || {}) },
        })
      : h('p', { class: 'w-fineprint', text: 'Phone starting…' });
    // The launcher owns the whole glass; every app keeps the rail as its dock.
    // Do not leave a CSS-hidden rail in the launcher: its buttons would still be
    // in the DOM, focusable and the first match for tab queries.
    phoneHost.closest('.w-phone-shell')?.classList.toggle('is-home', tab === 'home');
    if (tab === 'home') phoneHost.append(body);
    else phoneHost.append(rail, body);
  }

  function setPhoneData(payload) {
    state.phone = payload || null;
    const total = payload?.unread?.total || 0;
    phoneBadge.textContent = total > 99 ? '99+' : total ? String(total) : '';
    phoneBadge.classList.toggle('hidden', !total);
    phoneBtn.setAttribute('aria-label', total ? `Phone, ${total} unread` : 'Phone');
    if (state.phoneOpen) renderPhone();
  }

  /** Take the overlay and the pending promise, whatever kind of dialogue follows. */
  function openDialogue(resolve) {
    dialogueResolve = resolve;
    dialogueChoice = null;
    dialogueReceipt=false;
    state.dialogueOpen = true;
    root.classList.add('in-conversation');
    dialogueOverlay.hidden = false;
    measureDialogueClearance();
    dialogueChoices.innerHTML = '';
  }

  /** One footer: Continue between lines, Finish after a branch choice, or none. */
  function setDialogueFooter(label = null) {
    dialogueNext.hidden = !label;
    // `.w-btn` sets display, so the attribute alone does not hide the footer.
    dialogueNext.style.display = label ? '' : 'none';
    if (label) dialogueNext.textContent = label;
  }

  /**
   * The one branch option renderer. A story branch reports the chosen response
   * and waits for Finish; a list pick resolves on the click that picks it.
   */
  function choiceButton(option, { confirm = true } = {}) {
    return h(
      'button',
      {
        class: 'w-choice',
        type: 'button',
        onclick: () => {
          dialogueChoice = option.id;
          state.handlers.choice?.(option.id);
          if (!confirm) return finishDialogue();
          dialogueChoices.innerHTML = '';
          dialogueLine.textContent = option.response;
          setDialogueFooter('Finish ▸');
          if(dialogueOverlay.hasAttribute('data-pad-choice'))dialogueNext.focus({preventScroll:true});
        },
      },
      h('strong', { text: option.label }),
      confirm && option.response ? h('span', { text: option.response }) : null,
    );
  }

  /** Blocking conversation with optional branch. Resolves to the chosen id. */
  function playDialogue({ lines = [], branch = null, speakerFor = (id) => id, controllerChoice = false, completionReceipt = false } = {}) {
    return new Promise((resolve) => {
      dialogueQueue = lines.map((line) => ({ ...line, speaker: speakerFor(line.speakerId) || 'Player' }));
      dialogueIndex = 0;
      dialogueBranch = branch || null;
      openDialogue(resolve);
      dialogueReceipt=completionReceipt===true;
      if(controllerChoice){
        dialogueOverlay.setAttribute('data-pad-choice','');
        dialogueOverlay.setAttribute('aria-modal','true');
      }
      if (!lines.length) return finishDialogue(!dialogueReceipt);
      renderDialogueLine();
    });
  }

  function renderDialogueLine() {
    const line = dialogueQueue[dialogueIndex];
    if (!line) return;
    dialogueBox.classList.toggle('w-dialogue--cinematic', dialoguePresentation?.(line) === true);
    dialogueSpeaker.textContent = line.speaker;
    dialogueLine.textContent = line.line;
    dialogueChoices.innerHTML = '';
    // The ident is a real initial, not a stock portrait: every speaker in the
    // queue already has a name, so the monogram is honest and needs no asset.
    dialoguePortrait.textContent = (String(line.speaker || 'T').trim()[0] || 'T').toUpperCase();
    dialogueRole.textContent = dialogueIndex === 0 ? 'IN CONVERSATION' : 'CONTINUED';
    const expression = String(line.expression || EXPRESSION_BY_SPEAKER[line.speaker] || 'NEUTRAL').toUpperCase();
    dialogueExpression.textContent = expression;
    dialogueBeat.textContent = `${String(dialogueIndex + 1).padStart(2, '0')} / ${String(dialogueQueue.length).padStart(2, '0')}`;
    dialogueBox.dataset.speaker = line.speaker || '';
    dialogueBox.dataset.expression = expression.toLowerCase();
    dialoguePortrait.dataset.expression = expression.toLowerCase();
    setDialogueFooter('Continue ▸');
    if (dialogueIndex === dialogueQueue.length - 1 && dialogueBranch) {
      setDialogueFooter(null);
      dialogueBranch.options.forEach((option) => {
        dialogueChoices.appendChild(choiceButton(option));
      });
    }
    if(dialogueOverlay.hasAttribute('data-pad-choice')){
      const next=dialogueNext.hidden?dialogueChoices.querySelector('button'):dialogueNext;
      next?.focus({preventScroll:true});
    }
  }

  function advanceDialogue() {
    if (!state.dialogueOpen) return;
    // On a branch line the only way forward is a choice: advancing here would
    // skip the decision (and the consequence) entirely.
    if (dialogueBranch && dialogueIndex === dialogueQueue.length - 1 && !dialogueChoice) return;
    dialogueIndex += 1;
    if (dialogueIndex >= dialogueQueue.length) finishDialogue();
    else renderDialogueLine();
  }

  function finishDialogue(confirmed = true) {
    dialoguePresentation?.(null);
    dialogueBox.classList.remove('w-dialogue--cinematic');
    state.dialogueOpen = false;
    root.classList.remove('in-conversation');
    dialogueOverlay.hidden = true;
    if(dialogueOverlay.hasAttribute?.('data-pad-choice')){
      dialogueOverlay.removeAttribute('data-pad-choice');
      dialogueOverlay.removeAttribute('data-pad-ready');
      dialogueOverlay.removeAttribute('aria-modal');
    }
    if (dialogueOverlay.classList.contains('w-checkout')) {
      dialogueOverlay.classList.remove('w-checkout');
      root.classList.remove('in-market-checkout');
      dialogueOverlay.setAttribute('aria-label', 'Conversation');
      dialogueOverlay.removeAttribute('aria-modal');
      checkoutWallet.hidden = true;
      if (checkoutFocus?.isConnected) checkoutFocus.focus({ preventScroll: true });
      checkoutFocus = null;
    }
    root.style.removeProperty('--w-dialogue-clearance');
    dialogueQueue = [];
    const resolve = dialogueResolve;
    const choice = dialogueChoice;
    const result=dialogueReceipt?(confirmed?{confirmed:true,choice}:null):choice;
    dialogueReceipt=false;
    dialogueResolve = null;
    dialogueChoice = null;
    dialogueBranch = null;
    resolve?.(result);
  }

  /**
   * Abandon an open conversation. The pending `playDialogue()` resolves null,
   * so a cancelled line is never mistaken for a choice.
   */
  function cancelDialogue() {
    if (!state.dialogueOpen) return;
    dialogueChoice = null;
    finishDialogue(false);
  }

  /**
   * A single-screen choice: every option resolves the promise on the click that
   * picks it. Used where the list is the question (a setlist, a rack) so a pick
   * is one action, not a pick followed by a confirmation click. Story branches
   * keep `playDialogue`: their consequence deserves the beat.
   */
  function choose({ speaker = '', line = '', detail = '', options = [], checkout = null, controllerChoice = false } = {}) {
    return new Promise((resolve) => {
      dialogueQueue = [];
      dialogueIndex = 0;
      dialogueBranch = null;
      openDialogue(resolve);
      dialogueSpeaker.textContent = speaker;
      dialogueLine.textContent = detail ? `${line} ${detail}` : line;
      setDialogueFooter(null);
      if (checkout) {
        checkoutFocus = document.activeElement;
        dialogueOverlay.classList.add('w-checkout');
        root.classList.add('in-market-checkout');
        dialogueOverlay.setAttribute('aria-label', speaker || 'Market checkout');
        dialogueOverlay.setAttribute('aria-modal', 'true');
        checkoutWallet.textContent = 'Wallet ' + fmtMoney(checkout.cash);
        checkoutWallet.hidden = false;
      }
      if(controllerChoice){
        dialogueOverlay.setAttribute('data-pad-choice','');
        dialogueOverlay.setAttribute('aria-modal','true');
      }
      options.forEach((option) => {
        const button = choiceButton(option, { confirm: false });
        if (checkout) {
          button.dataset.kind = option.kind || 'buy';
          if (option.amount) button.append(h('span', { class: 'w-checkout-amount', text: option.amount }));
        }
        dialogueChoices.appendChild(button);
      });
      if (checkout||controllerChoice) dialogueChoices.querySelector('button')?.focus({ preventScroll: true });
    });
  }

  function showComplete({ title, subtitle, rewards, rows = [], primaryLabel = 'Continue', onPrimary, secondaryLabel = 'Main menu', onSecondary }) {
    state.completeOpen = true;
    completeHost.innerHTML = '';
    const save = state.save;
    const day = save?.world?.day;
    const level = save?.progress?.level || 1;
    const career = save?.profile?.careerLabel || 'Freelance';
    completeHost.append(
      h(
        'header',
        { class: 'tgg-cleared-head' },
        h('span', { class: 'w-kicker', text: 'MISSION COMPLETE' }),
        h(
          'div',
          { class: 'tgg-cleared-meta' },
          h('span', { text: day ? `MERIDIAN · DAY ${String(day).padStart(2, '0')}` : 'MERIDIAN · NIGHT' }),
          h('i', { 'aria-hidden': 'true' }),
          h('span', { text: `${career} · LV ${level}` }),
        ),
      ),
      h(
        'div',
        { class: 'tgg-cleared-main' },
        h(
          'section',
          { class: 'tgg-cleared-copy' },
          h('span', { class: 'tgg-cleared-stamp', 'aria-hidden': 'true', text: 'CLEARED' }),
          h('h2', { text: title }),
          subtitle ? h('p', { class: 'w-complete-sub', text: subtitle }) : null,
          rows.length ? h('ul', { class: 'w-complete-rows' }, rows.map((row) => h('li', { text: row }))) : null,
        ),
        h(
          'aside',
          { class: 'tgg-cleared-aside' },
          h('span', { class: 'tgg-cleared-aside-label', text: 'THE RUN' }),
          rewards
            ? rewards.replay
              ? h('p', { class: 'w-complete-sub', text: 'Replay — cash, reputation and XP were paid on your first clear.' })
              : h(
                  'div',
                  { class: 'w-rewards' },
                  h('div', {}, h('span', { text: 'Cash' }), h('strong', { text: fmtMoney(rewards.cash) })),
                  h('div', {}, h('span', { text: 'Reputation' }), h('strong', { text: `+${rewards.reputation}` })),
                  h('div', {}, h('span', { text: 'XP' }), h('strong', { text: `+${rewards.xp}` })),
                  rewards.parBonus ? h('div', { class: 'bonus' }, h('span', { text: 'Par bonus' }), h('strong', { text: fmtMoney(rewards.parBonus) })) : null,
                )
            : null,
          h(
            'div',
            { class: 'w-complete-actions' },
            h('button', {
              class: 'w-btn primary',
              type: 'button',
              text: primaryLabel,
              onclick: () => {
                hideComplete();
                onPrimary?.();
              },
            }),
            onSecondary
              ? h('button', {
                  class: 'w-btn',
                  type: 'button',
                  text: secondaryLabel,
                  onclick: () => {
                    hideComplete();
                    onSecondary();
                  },
                })
              : null,
          ),
        ),
      ),
      h('footer', { class: 'tgg-cleared-foot' }, h('span', { text: 'TGG WORLD 2027' }), h('span', { text: 'THE CITY REMEMBERS' })),
    );
    completeOverlay.hidden = false;
  }

  function hideComplete() {
    state.completeOpen = false;
    completeOverlay.hidden = true;
  }

  function drawMinimap({ map, player, van, mission, scene, heading = 0, markers = [], objective = null, route = null, localObjective = null } = {}) {
    if (!map) return;
    const canvas = miniCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0d1621';
    ctx.fillRect(0, 0, width, height);
    // Bounds derived from the scene, padded.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const consider = (x, z) => {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    };
    map.buildings?.forEach((b) => {
      consider(b.x - b.w / 2, b.z - b.d / 2);
      consider(b.x + b.w / 2, b.z + b.d / 2);
    });
    map.roads?.forEach((r) => {
      consider(r.x - r.w / 2, r.z - r.d / 2);
      consider(r.x + r.w / 2, r.z + r.d / 2);
    });
    if (player) consider(player.x, player.z);
    if (van) consider(van.x, van.z);
    // Pins outside the built footprint (a placed asset on an empty lot) must
    // still land inside the frame, or the map would draw it off-canvas.
    markers.forEach((marker) => {
      if (Number.isFinite(marker?.x) && Number.isFinite(marker?.z)) consider(marker.x, marker.z);
    });
    if (!Number.isFinite(minX)) {
      minX = -20;
      maxX = 20;
      minZ = -20;
      maxZ = 20;
    }
    const {scale,px,py}=radarViewport({minX,maxX,minZ,maxZ},player,width,height,!!van);
    // A local scale makes Chester's mile-long road map useful in a corner.
    // The phone still shows the whole district for planning.
    ctx.strokeStyle='#263746';
    ctx.lineWidth=1;
    ctx.beginPath();
    for(let x=18;x<width;x+=36){ctx.moveTo(x,0);ctx.lineTo(x,height);}
    for(let y=18;y<height;y+=36){ctx.moveTo(0,y);ctx.lineTo(width,y);}
    ctx.stroke();

    if (map.water) {
      ctx.fillStyle = '#122b3a';
      ctx.fillRect(px(map.water.x - map.water.w / 2), py(map.water.z - map.water.d / 2), map.water.w * scale, map.water.d * scale);
    }
    ctx.fillStyle = '#526275';
    (map.roads || []).forEach((road) => {
      ctx.fillRect(px(road.x - road.w / 2), py(road.z - road.d / 2), Math.max(2, road.w * scale), Math.max(2, road.d * scale));
    });
    // The active route is drawn over the roads, as one continuous line: it is
    // the road graph's answer, not a suggested straight line.
    if (Array.isArray(route) && route.length > 1) {
      ctx.strokeStyle = 'rgba(124,246,201,0.92)';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      route.forEach((point, index) => {
        if (index === 0) ctx.moveTo(px(point.x), py(point.z));
        else ctx.lineTo(px(point.x), py(point.z));
      });
      ctx.stroke();
    }
    ctx.fillStyle = '#283748';
    (map.buildings || []).forEach((building) => {
      ctx.fillRect(px(building.x - building.w / 2), py(building.z - building.d / 2), Math.max(2, building.w * scale), Math.max(2, building.d * scale));
      if (building.label && scale > 1.4) {
        ctx.fillStyle = 'rgba(220,228,238,0.55)';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(building.label, px(building.x), py(building.z) - 3);
        ctx.fillStyle = '#283748';
      }
    });
    (map.zones || []).forEach((zone) => {
      ctx.strokeStyle = '#f0a35e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(zone.x), py(zone.z), Math.max(3, zone.r * scale), 0, Math.PI * 2);
      ctx.stroke();
    });
    const mapPins = markers.filter(marker=>Number.isFinite(marker.x)&&Number.isFinite(marker.z));
    const edgePad=18;
    mapPins.forEach((marker) => {
      const x0=px(marker.x),y0=py(marker.z);
      const clipped=x0<edgePad||x0>width-edgePad||y0<edgePad+4||y0>height-edgePad;
      if(clipped && marker.kind!=='nav' && marker.kind!=='exit')return;
      const x=Math.max(edgePad,Math.min(width-edgePad,x0));
      const y=Math.max(edgePad+4,Math.min(height-edgePad,y0));
      const icon=marker.kind==='court'?'●':marker.kind==='home'?'⌂':marker.kind==='exit'?'65':'◆';
      ctx.fillStyle='#111924';
      ctx.fillRect(x-10,y-8,20,16);
      ctx.strokeStyle=marker.color||'#f0a35e';
      ctx.lineWidth=1;
      ctx.strokeRect(x-10+.5,y-8+.5,19,15);
      ctx.fillStyle=marker.color||'#f0a35e';
      ctx.textAlign='center';
      ctx.font='bold 11px sans-serif';
      ctx.fillText(icon,x,y+4);
      if(!clipped && scale>0.7 && marker.label){
        ctx.fillStyle='#f2f6ff';
        ctx.font='bold 9px sans-serif';
        ctx.fillText(marker.label,x,y-12);
      }
    });
    if (objective) {
      const pulse = 5 + (reducedMotion ? 0 : Math.abs(Math.sin(performance.now() / 320)) * 2.5);
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(objective.x), py(objective.z), pulse + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (van) {
      ctx.fillStyle = '#e6e2d6';
      ctx.beginPath();
      ctx.arc(px(van.x), py(van.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (player) {
      ctx.save();
      ctx.translate(px(player.x), py(player.z));
      ctx.rotate(-heading);
      ctx.fillStyle = '#7cf6c9';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (mission) {
      ctx.fillStyle = 'rgba(240,163,94,0.9)';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(mission, 8, 13);
    }
    if (localObjective || scene) {
      const caption=(localObjective||scene).toUpperCase();
      if(miniLabel.textContent!==caption)miniLabel.textContent=caption;
      miniLabel.title=localObjective||'';
    }
    if (!reducedMotion) {
      // subtle pulse while running, skipped for reduced motion
      ctx.strokeStyle = 'rgba(124,246,201,0.15)';
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
    }
  }

  // Touch joystick.
  let stickPointer = null;
  let stickThrottle = 0;
  // A thumb resting on the stick is not a direction. The stick reports zero
  // inside this fraction of its radius, and the ring shows the deadzone so a
  // player can see why a small nudge did nothing instead of deciding the
  // controls are broken.
  const STICK_DEADZONE = 0.18;
  let gasHeld = false;
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.setPointerCapture(event.pointerId);
    stickPointer = event.pointerId;
    state.touch.active = true;
    updateStick(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stickPointer) return;
    updateStick(event);
  });
  const endStick = (event) => {
    if (stickPointer != null && event.pointerId !== stickPointer) return;
    stickPointer = null;
    stickThrottle = 0;
    state.touch.x = 0;
    // Releasing the stick must not cancel a throttle the GAS pedal is holding.
    if (!gasHeld) state.touch.y = 0;
    state.touch.active = false;
    stick.classList.remove('engaged');
    stickKnob.style.transform = 'translate(0px, 0px)';
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);
  stick.addEventListener('lostpointercapture', endStick);

  function updateStick(event) {
    const rect = stick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const max = rect.width * 0.38;
    const length = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(length, max);
    const raw = clamped / max;
    // Rescale past the deadzone so the first usable movement is small rather
    // than a jump: full deflection still reaches 1.
    const scaled = raw <= STICK_DEADZONE ? 0 : (raw - STICK_DEADZONE) / (1 - STICK_DEADZONE);
    const nx = raw === 0 ? 0 : (dx / length) * scaled;
    const ny = raw === 0 ? 0 : (dy / length) * scaled;
    stick.classList.toggle('engaged', raw > STICK_DEADZONE);
    if (stickPointer != null) {
      state.touch.x = nx;
      stickThrottle = ny;
      // The pedal owns the throttle axis while it is held; the stick still
      // steers, so a player can hold GAS and turn at the same time.
      if (!gasHeld) state.touch.y = ny;
    }
    stickKnob.style.transform = `translate(${nx * max}px, ${ny * max}px)`;
  }

  // Throttle pedal. Writes the stick's forward axis while held and hands the
  // axis back on release (or leaves it to the stick if that is still down).
  gasBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    gasHeld = true;
    state.touch.y = -0.9;
    gasBtn.classList.add('active');
  });
  const releaseGas = () => {
    if (!gasHeld) return;
    gasHeld = false;
    state.touch.y = stickThrottle;
    gasBtn.classList.remove('active');
  };
  gasBtn.addEventListener('pointerup', releaseGas);
  gasBtn.addEventListener('pointercancel', releaseGas);
  gasBtn.addEventListener('pointerleave', releaseGas);

  proBoostBtn.addEventListener('pointerdown', event => {
    event.preventDefault();
    proBoostBtn.setPointerCapture(event.pointerId);
    state.touch.proBoost=true;
    proBoostBtn.classList.add('active');
  });
  const releaseProBoost = () => {
    state.touch.proBoost=false;
    proBoostBtn.classList.remove('active');
  };
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    proBoostBtn.addEventListener(event,releaseProBoost);

  let touchActionPending = false;
  interactBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    interactBtn.setPointerCapture(event.pointerId);
    touchActionPending = true;
    state.touch.interact = true;
    interactBtn.classList.add('active');
  });
  const releaseInteract = () => {
    state.touch.interact = false;
    interactBtn.classList.remove('active');
  };
  interactBtn.addEventListener('pointerup', releaseInteract);
  interactBtn.addEventListener('pointercancel', releaseInteract);
  interactBtn.addEventListener('lostpointercapture', releaseInteract);
  brakeBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    state.touch.brake = true;
    brakeBtn.classList.add('active');
  });
  const releaseBrake = () => {
    state.touch.brake = false;
    brakeBtn.classList.remove('active');
  };
  brakeBtn.addEventListener('pointerup', releaseBrake);
  brakeBtn.addEventListener('pointercancel', releaseBrake);

  function syncWorldTouchHud() {
    const visible = touchAllowed();
    if (visible === touch) return;
    touch = visible;
    hud.classList.toggle('w-hud--touch', visible);
    syncHomeTvDock();
    touchLayer.hidden = !visible;
    if (!document.body?.classList.contains('w-controller')) {
      promptHint.textContent = prompt.dataset.kind === 'hold' ? (touch ? 'HOLD' : 'HOLD E') : (touch ? 'ACT' : 'E');
    }
    if (!visible) {
      // Swapping to a pad while ACT or a pedal is held must not leave a
      // stuck action/axis after the pointer targets disappear.
      if (stickPointer != null && stick.hasPointerCapture?.(stickPointer)) {
        stick.releasePointerCapture(stickPointer);
      }
      releaseGas();
      endStick({ pointerId: stickPointer });
      releaseInteract();
      releaseBrake();
      touchActionPending = false;
    }
  }
  const touchPolicyObserver = typeof MutationObserver === 'function' && document.body
    ? new MutationObserver(syncWorldTouchHud) : null;
  touchPolicyObserver?.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-world-display'] });
  for (const query of displayQueries) {
    if (query?.addEventListener) query.addEventListener('change', syncWorldTouchHud);
    else query?.addListener?.(syncWorldTouchHud);
  }

  // Keyboard support for advancing dialogue.
  const onKey = (event) => {
    if (!state.dialogueOpen) return;
    if (dialogueOverlay.classList.contains('w-checkout')||dialogueOverlay.hasAttribute?.('data-pad-choice')) {
      event.stopImmediatePropagation(); // scoped dialogue owns Escape and keyboard navigation
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelDialogue();
      } else if (event.key === 'Tab') {
        const buttons = [...dialogueChoices.querySelectorAll('button')];
        if (buttons.length && ((!event.shiftKey && document.activeElement === buttons.at(-1)) ||
            (event.shiftKey && document.activeElement === buttons[0]) || !buttons.includes(document.activeElement))) {
          event.preventDefault();
          buttons[event.shiftKey ? buttons.length - 1 : 0].focus();
        }
      }
      // Enter/Space activate the focused checkout action natively.
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!dialogueNext.hidden) advanceDialogue();
    }
  };
  window.addEventListener('keydown', onKey);

  return {
    el: hud,
    state,
    setSpectrumOnline(online) { if (fiberBadge.hidden === online) fiberBadge.hidden = !online; },
    setDecorateHouse(visible) { decorateBtn.classList.toggle('hidden', !visible); },
    setStats,
    setMission,
    setTimer,
    setPrompt,
    setHomeTvRemote,
    showSubtitle,
    hideSubtitle,
    showToast,
    showTutorial,
    playDialogue,
    setDialoguePresentation(callback) { dialoguePresentation = typeof callback === 'function' ? callback : null; },
    choose,
    cancelDialogue,
    showComplete,
    hideComplete,
    drawMinimap,
    updateDrivingData,
    setRoadRadio,
    setCabinRide(label,aboard=false) {
      cabinBadge.hidden=!label;
      if(label&&cabinBadge.textContent!==label)cabinBadge.textContent=label;
      if(!aboard&&cabinBadge.dataset.aboard!=='true')return;
      cabinBadge.dataset.aboard=String(aboard);
      setCornerDriving(aboard);
    },
    setAdrenalineReadout,
    setChesterFootLayout(active) {
      hud.classList.toggle('w-hud--chester-foot', Boolean(active));
    },
    togglePhone,
    setPhoneData,
    setPaused,
    get paused() {
      return paused;
    },
    get dialogueOpen() {
      return state.dialogueOpen;
    },
    get phoneOpen() {
      return state.phoneOpen;
    },
    consumeTouchAction() {
      const pending = touchActionPending;
      touchActionPending = false;
      return pending;
    },
    get touchState() {
      return state.touch;
    },
    get overlayRoot() {
      return overlayHost;
    },
    setSave(save) {
      state.save = save;
      setStats(save ? saveSummary(save) : null);
      needs.update(save);
    },
    setMissions(missions) {
      state.missions = missions;
    },
    setContacts(contacts) {
      state.contacts = contacts;
    },
    bind(handlers) {
      state.handlers = handlers;
    },
    refreshPhone() {
      if (state.phoneOpen) renderPhone();
    },
    get phoneSection() {
      return state.phoneSection;
    },
    setProNitrous(active) {
      proBoostBtn.classList.toggle('hidden', !active);
      if(!active && state.touch.proBoost) releaseProBoost();
    },
    setTouchVisible(visible) {
      touchRequested = visible;
      syncWorldTouchHud();
    },
    setPortraitHorizon(instruments) {
      const active = !!instruments?.horizon;
      if (portraitHorizon.hidden === active) portraitHorizon.hidden = !active;
      if (!active) return;
      const { speedMph = 0, direction = 'N', fuel = 0 } = instruments;
      const key = speedMph + '/' + direction + '/' + fuel;
      if (portraitInstrumentKey === key) return;
      portraitInstrumentKey = key;
      horizonSpeed.textContent = speedMph;
      horizonGear.textContent = direction;
      horizonGear.dataset.reverse = String(direction === 'R');
      horizonFuel.textContent = fuel + '%';
    },
    /** Show the mobile camera control only while the player owns a vehicle. */
    setVehicleCamera({ active = false, mode = 'chase', label = 'Chase', short = 'CHASE', canCenterLook = false } = {}) {
      setCornerDriving(active);
      cameraBtn.classList.toggle('hidden', !active);
      centerCabinBtn.classList.toggle('hidden', !active || !canCenterLook);
      gasBtn.classList.toggle('hidden', !active);
      if (!active && gasHeld) releaseGas();
      drivingViewBtn.classList.toggle('hidden', !active);
      if (!active && drivingView) setDrivingView(false);
      cameraBtn.dataset.mode = mode;
      cameraBtn.textContent = short || 'CAM';
      cameraBtn.title = `${label} camera · C / CAM to change`;
      cameraBtn.setAttribute('aria-label', `${label} camera · change`);
    },
    destroy() {
      touchPolicyObserver?.disconnect();
      for (const query of displayQueries) {
        if (query?.removeEventListener) query.removeEventListener('change', syncWorldTouchHud);
        else query?.removeListener?.(syncWorldTouchHud);
      }
      fullscreenButton.destroy?.();
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      root.classList.remove('w-driving-view');
      window.removeEventListener('keydown', onKey);
      hud.remove();
      overlayHost.remove();
    },
  };
}

function saveSummary(save) {
  const level = save.progress?.level || 1;
  return {
    name: save.profile?.name || 'Newcomer',
    career: save.profile?.careerLabel,
    cash: save.profile?.cash || 0,
    reputation: save.profile?.reputation || 0,
    level,
    rank: save.profile?.rank || rankFor(level),
  };
}

function rankFor(level) {
  const ranks = ['Unknown', 'Open Mic', 'Local Feature', 'Session Player', 'Room Holder', 'Headliner', 'City Sound', 'Name in Lights', 'Meridian Signature'];
  return ranks[Math.min(Math.max(level - 1, 0), ranks.length - 1)];
}

export { TRACKS };
