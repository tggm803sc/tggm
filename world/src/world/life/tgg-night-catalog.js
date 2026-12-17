/** Original late-night Chester/Studio 808 additions. Sizes are authored model
 * envelopes in metres, matching placement and preview. Finish samples are
 * removable furnishings; none cuts a structural wall or changes a floor plan.
 */
import { TGG_BUILD_CATEGORIES as CATEGORY } from './tgg-build-catalog.js';

const add = (key,label,category,w,d,h,price,color,{seatY,restY,use,placement}={})=>Object.freeze({
 id:'tgg-night-'+key, shape:'tgg-night-'+key, label, category:CATEGORY[category], w,d,h,price,color, collection:'night',
 ...(seatY===undefined?{}:{seatY}),...(restY===undefined?{}:{restY}),...(use?{use}:{}),...(placement?{placement}:{}),
});

export const TGG_NIGHT_CATALOG=Object.freeze([
 // Comfort
 add('wrap-sectional','Moonlight wraparound sectional',0,2.16,1.28,.90,540,0x44575e,{seatY:.48,use:'sit2'}),
 add('canopy-bed','Halo canopy bed with LED rail',0,1.52,2.08,2.15,610,0x525064,{use:'bed',restY:.635}),
 add('studio-chair','High-back studio operator chair',0,.70,.68,1.13,165,0x53585f,{seatY:.46}),
 add('theater-recliner','Power cinema lounger',0,.91,1.06,1.05,265,0x443b46,{seatY:.47}),
 add('ottoman','Tuck-away storage ottoman',0,.72,.56,.45,105,0x645550,{seatY:.45}),
 add('patio-lounger','Reclining patio chaise',0,.69,1.72,.92,150,0x768378,{seatY:.42,placement:'outdoor'}),
 add('garden-bench','Slatted patio loveseat',0,1.24,.55,.89,155,0x826547,{seatY:.44,use:'sit2',placement:'outdoor'}),
 // Surfaces
 add('waterfall-island','Waterfall island with breakfast ledge',1,1.58,.88,1.01,440,0x78807d),
 add('lift-coffee','Lift-top smoked-oak coffee table',1,1.07,.62,.44,132,0x59473a),
 add('hex-side','Hexagonal bronze side table',1,.52,.50,.55,107,0x876745),
 add('bistro-table','Round perforated patio table',1,.82,.82,.74,140,0x65736d,{placement:'outdoor'}),
 add('broadcast-desk','Split-level broadcast desk',1,1.42,.71,.96,233,0x68534c),
 add('console-shelf','Floating-look media credenza',1,1.45,.44,.66,185,0x645449),
 add('record-crate','Flip-through vinyl crate',1,.58,.44,.77,95,0x735648,{use:'listen'}),
 // Electronics and Studio 808
 add('vocal-suite','Glass vocal booth with pop filter',2,1.18,1.03,2.15,685,0x4c5360,{use:'record'}),
 add('midi-station','49-key MIDI workstation',2,1.08,.54,.93,284,0x465159,{use:'mix'}),
 add('dj-decks','Twin-deck DJ station',2,1.36,.58,.94,420,0x4d525d,{use:'listen'}),
 add('wide-tv','75-inch cinema TV and soundbar',2,1.70,.53,1.39,535,0x2b3340,{use:'watch'}),
 add('game-console','Console and controller charging dock',2,.57,.41,.75,260,0x505362,{use:'play'}),
 add('arcade-upright','Upright Neon Runner arcade cabinet',2,.67,.63,1.62,340,0x3b4e62,{use:'play'}),
 add('drum-pads','Velocity-sensitive 4×4 pad station',2,.61,.51,.92,178,0x475152,{use:'mix'}),
 add('rack-unit','18U signal processor rack',2,.56,.54,1.08,246,0x45505c,{use:'mix'}),
 add('headphone-post','Headphone tree and listening amp',2,.36,.39,1.16,101,0x705d53,{use:'listen'}),
 add('led-ring','Bi-color LED ring with camera mount',2,.49,.53,1.64,144,0x49515d,{use:'lights'}),
 // Appliances / outdoor
 add('double-fridge','French-door refrigerator with freezer drawer',3,.94,.73,1.84,535,0xb9c2c7,{use:'drink'}),
 add('bbq-cart','Four-burner patio BBQ cart',3,1.19,.62,1.09,284,0x78817d,{use:'grill',placement:'outdoor'}),
 add('espresso-cart','Espresso station and cup rail',3,.67,.47,1.08,195,0x837469,{use:'drink'}),
 add('induction-range','Ceramic induction range',3,.70,.64,.94,313,0x555f64,{use:'cook'}),
 add('beverage-cooler','Glass-door beverage chiller',3,.54,.55,1.03,210,0x6f868b,{use:'drink'}),
 // Decor, displays and sport
 add('platinum-plaque','Platinum record award on easel',4,.64,.35,1.45,158,0x889ca5,{use:'inspect'}),
 add('sneaker-vitrine','Illuminated sneaker display case',4,.79,.46,1.48,285,0x6a656a,{use:'lights'}),
 add('studio-safe','Steel gear safe with digital keypad',4,.60,.54,.75,265,0x485053,{use:'store'}),
 add('rgb-totem','RGB corner light tower',4,.29,.29,1.30,91,0x4b5265,{use:'lights'}),
 add('drum-lamp','Caned spool floor lamp',4,.44,.43,1.55,105,0x95734b,{use:'lights'}),
 add('fern-copper','Copper bowl fern stand',4,.54,.52,.92,102,0x896546),
 add('basketball-hoop','Driveway basketball hoop and padded base',4,1.05,1.26,3.17,245,0x4f5762,{use:'shoot',placement:'outdoor'}),
 // Wall / floor dressing (freestanding panels are furniture, not remodels)
 add('acoustic-cloud','Slatted acoustic diffuser screen',5,.94,.32,1.76,154,0x82674f),
 add('acoustic-tiles','Pyramid foam baffle tower',5,.69,.32,1.59,133,0x4d5567),
 add('rgb-wall','RGB corner wall-wash panels',5,.92,.33,1.64,192,0x505e66,{use:'lights'}),
 add('reed-partition','Fluted walnut room divider',5,1.05,.34,1.81,178,0x826242),
 add('dance-floor','Inlaid dance-floor sample',5,1.02,.97,.032,110,0x634633,{placement:'floor-cover'}),
 add('rug-night','Midnight geometric studio rug',5,1.35,.87,.022,76,0x50507a,{placement:'floor-cover'}),
]);
