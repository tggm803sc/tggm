/** Design Bible §7. New canonical ownership IDs leave legacy saves untouched. */
export const MOTORS_ID = Object.freeze({
  COUPE:'vm-coupe-sport', BANDIT:'vm-muscle-bandit', VELVET:'vm-lowrider-velvet',
  HAULER:'vm-suv-hauler', STING:'vm-bike-sting', SLIDE:'vm-drift-hachi', SONATA:'vm-hyper-sonata',
});
const model = (row) => Object.freeze({...row,scale:Object.freeze(row.scale),tuning:Object.freeze(row.tuning),motors:Object.freeze(row.motors)});
export const MOTORS_CLASSES = Object.freeze([
  model({id:MOTORS_ID.COUPE,name:'Coupe 808',body:'performance-sedan',bodyId:'coupe',scale:[.97,.86,.93],
    seats:2,paint:'#306f91',plate:'TGG 808S',tuning:{maxSpeed:28.5,acceleration:11.9,grip:1.04,maxSteer:.56,steerSpeed:4.7},
    motors:{label:'Sport',role:'Starter',skin:'sport',wetGrip:.84,driftCeiling:1,unlockRank:1}}),
  model({id:MOTORS_ID.BANDIT,name:'Bandit 440',body:'performance-sedan',bodyId:'muscle',scale:[1.07,.95,1.09],
    seats:4,paint:'#7f392a',plate:'TGG 440',tuning:{maxSpeed:39,acceleration:18.6,brakeForce:25,grip:.87,maxSteer:.43,steerSpeed:3.2,handbrakeYaw:1.27,rollingResistance:1.4},
    motors:{label:'Muscle',role:'Straight-line',skin:'muscle',wetGrip:.74,driftCeiling:1.05,unlockRank:1}}),
  model({id:MOTORS_ID.VELVET,name:'Velvet Low',body:'performance-sedan',bodyId:'muscle',scale:[1.055,.88,1.13],
    seats:4,paint:'#632a71',plate:'TGG LOW',tuning:{maxSpeed:25.5,acceleration:9.4,brakeForce:26,grip:.97,maxSteer:.49,steerSpeed:3.7},
    motors:{label:'Lowrider',role:'Style',skin:'lowrider',wetGrip:.81,driftCeiling:.92,unlockRank:1,hydraulics:true}}),
  model({id:MOTORS_ID.HAULER,name:'Block Hauler',body:'cargo-van',bodyId:'suv',scale:[1.02,.96,1.01],
    seats:6,paint:'#4c5540',plate:'TGG CREW',tuning:{maxSpeed:26.8,acceleration:9.8,brakeForce:29,grip:.95,maxSteer:.48,steerSpeed:3.55,handbrakeYaw:1.1},
    motors:{label:'Cargo SUV',role:'Crew',skin:'crew',wetGrip:.90,driftCeiling:.81,unlockRank:1,cargo:true}}),
  model({id:MOTORS_ID.STING,name:'Sting 250',body:'motorcycle',bodyId:'motorcycle',scale:[.94,.98,.92],
    seats:1,paint:'#b69322',plate:'TGG 250',tuning:{maxSpeed:31,acceleration:15.2,grip:1.04,maxSteer:.67,steerSpeed:5.9,steerReturn:7.1},
    motors:{label:'Motorbike',role:'Undertow',skin:'bike',wetGrip:.77,driftCeiling:.93,unlockRank:1,narrow:true}}),
  model({id:MOTORS_ID.SLIDE,name:'Slide 86',body:'performance-sedan',bodyId:'coupe',scale:[.95,.89,.92],
    seats:2,paint:'#16715c',plate:'TGG 086',tuning:{maxSpeed:34,acceleration:14.7,grip:.91,maxSteer:.65,steerSpeed:5.7,steerReturn:6.8,handbrakeYaw:2.16},
    motors:{label:'Drift',role:'Drift events',skin:'drift',wetGrip:.63,driftCeiling:1.55,unlockRank:1}}),
  model({id:MOTORS_ID.SONATA,name:'Sonata GT',body:'performance-sedan',bodyId:'coupe',scale:[1.10,.83,1.035],
    seats:2,paint:'#2343a0',plate:'TGG GT6',tuning:{maxSpeed:47,acceleration:20.4,brakeForce:37,grip:1.11,maxSteer:.43,steerSpeed:4.25,handbrakeYaw:1.13,drag:.37},
    motors:{label:'Hypercar',role:'Endgame',skin:'hyper',wetGrip:.86,driftCeiling:1.12,unlockRank:6}}),
]);
export const MOTORS_IDS = Object.freeze(MOTORS_CLASSES.map(({id})=>id));
