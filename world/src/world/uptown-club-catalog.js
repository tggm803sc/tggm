/** Fictional Charlotte clubs on existing Studio Row, not real venues or doors. */
const club = (value) => Object.freeze(value);
export const UPTOWN_CLUBS = Object.freeze([
  club({
    id:'afterline', name:'Afterline', promoterId:'lena-cross', promoter:'Lena Cross',
    open:22, close:4, x:-40, z:-129, w:28, d:24, height:12,
    color:'#ef9e56', wash:'#ffbe7a', accent:'#ff8a68', auditionScore:54,
    residencyScore:60, auditionPay:90, residencyPay:215,
    invite:'This room likes a patient build. Give me two released songs and stay on the drops.',
    greenRoom:'Gold Room · the engineer’s listening booth',
    hosts:['Late drops. Warm speakers. No shortcuts.','The best slot is the one the crowd asks you to play twice.'],
  }),
  club({
    id:'violet-switch', name:'Violet Switch', promoterId:'marcus-banks', promoter:'Marcus Banks',
    open:23, close:5, x:124, z:-129, w:28, d:24, height:15,
    color:'#bd9cff', wash:'#b6a3ff', accent:'#82dcfb', auditionScore:60,
    residencyScore:64, auditionPay:110, residencyPay:245,
    invite:'The upper floor wants the hook early. Bring two finished releases and land the cues.',
    greenRoom:'Switch Lounge · upstairs-list after-hours club',
    hosts:['The room stays late for a new sound. Show me yours.','A packed room doesn’t make you a resident; bringing it back does.'],
  }),
]);
export const UPTOWN_ARENA = club({
  id:'uptown-arena', name:'Uptown Arena', promoterId:'monique-bell', promoter:'Monique Bell',
  open:18, close:2, x:70, z:-134, w:18, d:22, height:15,
  color:'#52f1d6', wash:'#b6a3ff', accent:'#f798c8', auditionScore:56,
  residencyScore:62, auditionPay:160, residencyPay:290,
  invite:'The plaza heard your soundcheck. Bring two releases and hit the stage cues.',
  greenRoom:'Rooftop VIP Lounge · skyline deck',
  hosts:['Welcome to Uptown Arena. Shows start here at six.', 'Artists who earn a residency ride the lift to the skyline deck.'],
});
export const UPTOWN_VENUES = Object.freeze([...UPTOWN_CLUBS, UPTOWN_ARENA]);
export const uptownClub = id => UPTOWN_VENUES.find(row=>row.id===id) ?? null;
export const uptownDoor = club => ({x:club.x,z:club.z+club.d/2+5});
export const UPTOWN_PROMOTER_DESK=Object.freeze({x:4.45,z:2.45,radius:1.65});
export const UPTOWN_VIP_DOOR=Object.freeze({x:7.3,z:-2.85,radius:1.8});
export const UPTOWN_VIP_LOUNGE=Object.freeze({x:10.3,z:-4.75,radius:1.15});
