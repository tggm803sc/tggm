/** The Night catalog's 125 placeable source types, before any theme/variant
 * expansion. Original models: no imported game assets or external URLs.
 * Placement is an envelope, not a structural editor or permission override.
 */
import { TGG_NIGHT_CATALOG } from './tgg-night-catalog.js';

export const TGG_PROCEDURAL_CATEGORIES=Object.freeze([
 'Studio 808','Living Room','Bedroom & Wardrobe','Kitchen & Dining','Bathroom & Wellness',
 'Gaming & Flex Props','Lighting','Decor & Plants','Outdoor & Yard','Walls/Floors/Doors/Windows',
]);
const C=TGG_PROCEDURAL_CATEGORIES;
const NIGHTS=Object.freeze([
 ['studio-chair','broadcast-desk','record-crate','vocal-suite','midi-station','dj-decks','drum-pads','rack-unit','headphone-post','acoustic-cloud','acoustic-tiles'],
 ['wrap-sectional','theater-recliner','ottoman','lift-coffee','hex-side','console-shelf','wide-tv'],
 ['canopy-bed'],
 ['waterfall-island','double-fridge','espresso-cart','induction-range','beverage-cooler'],
 [],
 ['game-console','arcade-upright','sneaker-vitrine','studio-safe'],
 ['led-ring','rgb-totem','drum-lamp','rgb-wall'],
 ['platinum-plaque','fern-copper'],
 ['patio-lounger','garden-bench','bistro-table','bbq-cart','basketball-hoop'],
 ['reed-partition','dance-floor','rug-night'],
]);
const inheritedCategories=new Map(NIGHTS.flatMap((names,i)=>names.map(name=>['tgg-night-'+name,C[i]])));
const inherited=TGG_NIGHT_CATALOG.map(def=>{
 const category=inheritedCategories.get(def.id);
 if(!category)throw new Error('Uncategorized Night archetype: '+def.id);
 const form=def.id.slice('tgg-night-'.length);
 return Object.freeze({...def,form,profile:form,category,dockCategory:category,source:'night'});
});

const row=(family,form,label,category,w,d,h,price,color,opts={})=>Object.freeze({
 id:'tgg-arch-'+form,shape:'catalog-'+family,form,profile:form,label,category:C[category],dockCategory:C[category],
 w,d,h,price,color,...opts,
});
const options=(use,attrs={})=>({...(use?{use}:{}),...attrs});
const seat=(seatY,use)=>({seatY,...(use?{use}:{})});
const rest=restY=>({use:'bed',restY});
const yard=(use,extra={})=>({placement:'outdoor',...(use?{use}:{}),...extra});
const floor=Object.freeze({placement:'floor-cover'});

const additional=[
 // Studio 808: individual recording, capture, room-treatment and storage forms.
 row('rig','condenser-mic','Condenser microphone and boom',0,.52,.69,1.67,129,0x666e72,options('record')),
 row('rig','reel-recorder','Open-reel tape recorder',0,.62,.46,1.08,275,0x6c645d,options('record')),
 row('rig','modular-synth','Patch-cable modular synthesizer',0,.85,.58,1.08,327,0x494e59,options('mix')),
 row('rig','rack-patchbay','Low-profile jack patchbay',0,.65,.44,.86,186,0x616069,options('mix')),
 row('rig','drum-machine','Swing drum machine workstation',0,.61,.51,.92,164,0x766458,options('mix')),
 row('rig','acoustic-gobo','Staggered acoustic gobo',0,.89,.39,1.68,115,0x677662),
 row('rig','studio-subwoofer','Ported studio subwoofer',0,.43,.48,.55,162,0x44494f,options('listen')),
 row('rig','ribbon-mic','Ribbon microphone and shock mount',0,.51,.48,1.46,149,0x6d6158,options('record')),
 row('rig','talkback-panel','Talkback cue station',0,.54,.44,1.02,136,0x565c6a,options('record')),
 row('storage','mic-locker','Vented microphone locker',0,.64,.47,1.63,153,0x575f6b),
 row('storage','tape-cart','Rolling session tape cart',0,.66,.55,.82,118,0x6a6050),
 row('storage','instrument-rack','Tilt-back guitar rack',0,1.08,.45,1.32,159,0x765948),

 // Living Room: meaningful seat heights allow existing Live actions.
 row('seating','settee','Compact tufted settee',1,1.36,.70,.83,244,0x78635b,seat(.44,'sit2')),
 row('seating','wingback','Deep wingback armchair',1,.83,.79,1.04,216,0x6a514a,seat(.46)),
 row('seating','modular-pouf','Firm circular lounge pouf',1,.61,.61,.405,78,0x675a6d,seat(.39)),
 row('seating','floor-cushion','Layered reading floor cushion',1,.71,.64,.27,59,0x9e7666,seat(.25)),
 row('storage','bookshelf','Staggered library bookshelf',1,1.02,.34,1.69,152,0x775e4b),
 row('storage','record-cabinet','Compartment record cabinet',1,.96,.39,.88,133,0x74575a,options('listen')),
 row('table','nesting','Offset nesting tables',1,.91,.64,.58,125,0x816650),
 row('table','pedestal','Round sculpted pedestal table',1,.74,.73,.59,113,0x8a746d),
 row('media','projector-console','Short-throw projector console',1,1.19,.44,.75,285,0x524d58,options('watch')),

 // Bedroom & Wardrobe: compact variants do not depend on room remodeling.
 row('bed','bunk','Twin bunk with ladder',2,1.02,1.94,1.78,390,0x697566,rest(.44)),
 row('bed','platform-drawers','Drawer-base platform bed',2,1.34,2.02,.96,365,0x6e5c57,rest(.44)),
 row('bed','futon','Fold-down guest futon',2,1.22,1.78,.77,245,0x74647a,rest(.40)),
 row('storage','armoire','Tall paneled wardrobe armoire',2,.91,.56,1.86,239,0x81654d),
 row('storage','tallboy','Tallboy chest of five drawers',2,.63,.49,1.21,185,0x877160),
 row('storage','shoe-tower','Slanted shoe organizer',2,.63,.40,1.43,143,0x68716a),
 row('storage','clothes-rack','Open wardrobe clothing rail',2,1.01,.48,1.56,128,0x63666c),
 row('storage','vanity','Three-panel mirror vanity',2,.97,.45,1.49,217,0x87716a),

 // Kitchen & Dining: usable appliance footprints, no built plumbing.
 row('kitchen','range-hood-cart','Cooking cart with extraction canopy',3,.86,.61,1.61,271,0x667275,options('cook')),
 row('kitchen','bakery-oven','Windowed countertop bakery oven',3,.63,.59,1.11,245,0x727673,options('cook')),
 row('kitchen','dual-sink-island','Twin-basin sink island',3,1.34,.71,1.13,346,0x7e7d72,options('wash')),
 row('kitchen','upright-freezer','Upright freezer cabinet',3,.66,.66,1.60,307,0xa1a9a7,options('drink')),
 row('kitchen','dish-machine','Freestanding dishwasher',3,.61,.62,.94,240,0x7f8b8d,options('wash')),
 row('kitchen','water-station','Bottle water dispenser',3,.37,.42,1.18,107,0x87919a,options('drink')),
 row('kitchen','gravity-soda','Four-tap soda fountain',3,.77,.56,1.23,242,0x695f5d,options('drink')),
 row('kitchen','platter-warmer','Covered buffet warming cart',3,.91,.60,1.00,170,0xa49b83,options('cook')),
 row('table','breakfast-counter','Breakfast bar with footrail',3,1.17,.53,1.01,149,0x795b49),
 row('table','banquet-folding','Folding banquet table',3,1.38,.62,.74,117,0x737974),

 // Bathroom & Wellness, reusable in any furnishing zone with clearance.
 row('wash','clawfoot-tub','Roll-top clawfoot bath',4,.78,1.58,.78,312,0x86a2a0,options('wash')),
 row('wash','pedestal-sink','Porcelain pedestal sink',4,.52,.48,1.01,149,0xa9b0a9,options('wash')),
 row('wash','standing-shower','Glass walk-in shower',4,.83,.86,1.96,306,0x899fa0,options('wash')),
 row('wash','towel-warmer','Freestanding heated towel ladder',4,.53,.35,1.18,119,0x8c9394),
 row('wash','compact-toilet','Compact ceramic toilet',4,.47,.68,.83,126,0xaaae9d,options('wash')),
 row('wash','vanity-mirror','Backlit wellness mirror stand',4,.65,.35,1.56,153,0x90968e,options('lights')),
 row('wash','hamper-sorter','Three-bin laundry hamper',4,.84,.43,.78,81,0x907e6d),
 row('wash','massage-bed','Face-cradle massage table',4,.66,1.71,.81,188,0x7e6d67,rest(.68)),
 row('wash','scale-station','Balance scale and step station',4,.49,.47,1.16,111,0x7d8c8a,options('inspect')),
 row('wash','sauna-bench','Slatted wellness bench',4,.95,.53,.79,128,0x947156,seat(.45)),

 // Gaming & Flex Props: individually modelled forms, same bounded Live actions.
 row('arcade','pinball','Mechanical pinball cabinet',5,.62,1.04,1.57,337,0x74565d,options('play')),
 row('arcade','air-hockey','Air hockey game table',5,1.02,1.52,.93,306,0x577182,options('play')),
 row('arcade','foosball','Eight-rod foosball table',5,1.14,.88,.92,285,0x626e58,options('play')),
 row('arcade','racing-cabinet','Cockpit racing cabinet',5,.88,1.27,1.34,394,0x59616c,options('play')),
 row('arcade','dance-pad','Arcade foot-pad station',5,1.02,1.02,1.03,247,0x58678b,options('play')),
 row('arcade','streaming-pod','Dual-screen streaming pod',5,1.09,.64,1.37,351,0x625875,options('play')),
 row('arcade','display-robot','Collectible robot scale statue',5,.51,.46,1.14,166,0x827666,options('inspect')),
 row('arcade','gaming-monitor-arm','Stacked arm-mounted game displays',5,.82,.52,1.36,229,0x575f6d,options('play')),
 row('arcade','pool-table','Pocket billiards table',5,1.43,.88,.86,296,0x577461,options('play')),
 row('arcade','dart-backboard','Freestanding dartboard cabinet',5,.71,.31,1.77,121,0x795954,options('play')),

 // Lighting: set pieces use emissive meshes, not extra scene-wide lights.
 row('lamp','arc-floor','Arc lamp with hanging shade',6,.72,.52,1.75,131,0x9b8868,options('lights')),
 row('lamp','banker-desk','Green-glass banker lamp on stand',6,.43,.38,1.10,96,0x657d61,options('lights')),
 row('lamp','paper-lantern','Three-globe paper lantern stand',6,.49,.46,1.62,108,0x9e887b,options('lights')),
 row('lamp','industrial-cage','Caged Edison lamp tower',6,.49,.48,1.56,127,0x777972,options('lights')),
 row('lamp','vanity-bulbs','Bulb-strip makeup light stand',6,.68,.34,1.68,155,0x7c7492,options('lights')),

 // Decor & Plants: recognizable leaf structures and original ornaments.
 row('plant','snake','Upright snake plant in stone pot',7,.38,.38,.89,67,0x70815c),
 row('plant','monstera','Split-leaf monstera planter',7,.56,.58,1.10,103,0x5d775a),
 row('plant','reed','Potted reed cluster',7,.47,.49,1.24,76,0x888358),
 row('plant','bonsai','Bonsai on display plinth',7,.60,.42,.79,141,0x737b55),
 row('plant','terrarium','Glass terrarium on pedestal',7,.44,.43,.94,119,0x6c7c74),
 row('architecture','framed-print','Oversize easel art print',7,.66,.32,1.29,102,0x8e6d58,options('inspect')),
 row('architecture','clock-pedestal','Standing clock display',7,.57,.31,1.70,138,0x756054,options('inspect')),
 row('architecture','sculptural-fountain','Three-basin fountain sculpture',7,.57,.56,1.02,152,0x72858a,options('inspect')),

 // Outdoor & Yard are explicitly yard-only placeables.
 row('outdoor','picnic-bench','A-frame picnic bench and table',8,1.53,1.31,.79,226,0x8f7052,yard(null,{seatY:.44})),
 row('outdoor','umbrella-table','Patio table with canvas umbrella',8,1.13,1.13,1.84,227,0x807366,yard()),
 row('outdoor','planter-box','Raised garden planter bed',8,.96,.53,.72,130,0x747d59,yard()),
 row('outdoor','firepit','Round yard fire-pit model',8,.69,.69,.50,132,0x7e6556,yard(null)),
 row('outdoor','yard-swing','A-frame two-seat porch swing',8,1.28,.85,1.56,239,0x827069,yard('sit2',{seatY:.44})),
 row('outdoor','popup-cart','Wheeled patio serving cart',8,.88,.56,1.31,181,0x80745d,yard()),

 // Freestanding building samples and a walkable, removable floor patch.
 row('architecture','wall-section','Molded wainscot wall sample',9,.92,.29,1.77,133,0x8e8274),
 row('architecture','inward-door','Inward-panel door in display frame',9,.91,.29,1.94,148,0x8d674a),
 row('architecture','picture-window','Picture window in display frame',9,1.06,.33,1.48,162,0x878d86),
 row('architecture','glass-block-screen','Glass-block privacy screen',9,.94,.29,1.63,163,0x7c9391),
 row('surface','checkerboard','Checked porcelain floor sample',9,.97,.97,.031,97,0x625d65,floor),
];

export const TGG_PROCEDURAL_ARCHETYPES=Object.freeze([...inherited,...additional]);
