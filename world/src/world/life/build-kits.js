/** TGG Build Studio starter expansion catalog.
 * 12 finish collections x 10 furniture families = 120 data-only add-on
 * groups. Each group contains two finish variants of an original procedural
 * form. These are catalog kits, not full game/DLC expansion releases.
 * No external assets, URLs, scripts, or executable pack payloads.
 */
const themes=[
 ['modern','Modern','0xd0c9bc','0x3f4852'],
 ['urban','Urban loft','0x575e68','0x936648'],
 ['studio','Recording studio','0x303842','0x7a4a39'],
 ['luxury','Luxury','0xd5c6ac','0x464043'],
 ['classic','Classic','0x976942','0x4f362b'],
 ['minimal','Minimal','0xf0eee7','0x8b9297'],
 ['coastal','Coastal','0x789fa9','0xdad1b8'],
 ['retro','Retro','0xbd8452','0x667a57'],
 ['industrial','Industrial','0x55575a','0x92775c'],
 ['natural','Natural wood','0xaf8966','0x6c7a5a'],
 ['night','Nightlife','0x473e65','0x2e5c69'],
 ['warm','Warm home','0xb78370','0x85734f'],
];
const families=[
 {id:'chair',label:'Lounge chair',category:'Seating',shape:'chair',w:.75,d:.75,h:.88,seatY:.46,price:120},
 {id:'stool',label:'Studio stool',category:'Seating',shape:'stool',w:.5,d:.5,h:.48,seatY:.48,price:55},
 {id:'table',label:'Side table',category:'Tables',shape:'table',w:.5,d:.5,h:.55,price:65},
 {id:'sofa',label:'Compact sofa',category:'Seating',shape:'sofa',w:1.5,d:.75,h:.9,seatY:.46,price:260},
 {id:'desk',label:'Writing desk',category:'Workspaces',shape:'desk',w:1.0,d:.5,h:.75,price:140},
 {id:'bed',label:'Compact single bed',category:'Bedroom',shape:'bed',w:.85,d:1.75,h:.72,price:210},
 {id:'shelf',label:'Bookcase',category:'Storage',shape:'shelf',w:.75,d:.35,h:1.65,price:95},
 {id:'dresser',label:'Dresser',category:'Storage',shape:'dresser',w:.75,d:.45,h:.9,price:110},
 {id:'plant',label:'Planter',category:'Decor',shape:'plant',w:.4,d:.4,h:.85,price:35},
 {id:'bench',label:'Entry bench',category:'Seating',shape:'bench',w:1,d:.5,h:.46,seatY:.46,price:85},
];
export const BUILD_PACK_FORMAT='tgg.build-kit.v1';
const freeze=Object.freeze;
export const BUILD_KITS=freeze(themes.flatMap(([theme,themeLabel,a,b])=>families.map(f=>{
 const id='kit-'+theme+'-'+f.id;
 const items=[a,b].map((hex,index)=>freeze({
  ...f,id:id+'-'+(index+1),packId:id,theme,
  label:themeLabel+' '+f.label.toLowerCase()+' · '+(index?'B':'A'),
  color:Number(hex),finish:index?'B':'A',
 }));
 return freeze({format:BUILD_PACK_FORMAT,id,label:themeLabel+' '+f.label,theme,category:f.category,items:freeze(items)});
})));
export const KIT_FURNITURE=freeze(BUILD_KITS.flatMap(k=>k.items));
export const BUILD_CATEGORIES=freeze([...new Set([...families.map(f=>f.category),'Appliances'])]);
export const BUILD_THEMES=freeze(themes.map(([id,label])=>freeze({id,label})));
export function filterBuildItems(items,{query='',category='',theme=''}={}){
 const q=String(query).trim().toLowerCase();
 return items.filter(i=>(!category||i.category===category)&&(!theme||i.theme===theme)&&(!q||[i.label,i.id,i.category,i.theme].join(' ').toLowerCase().includes(q)));
}
