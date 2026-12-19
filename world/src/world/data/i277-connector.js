/** Compressed connector geometry. The real name and Exit 9 reference are from
 * NCDOT's I-77 technical requirements (I-277 / John Belk Freeway).
 * The road joins TGG's fictional 9th Street, not a surveyed Charlotte ramp.
 */
const freezePoints = points => Object.freeze(points.map(([x,z])=>Object.freeze({x,z})));
export const I277_RAMP_WIDTH = 5.5;
export const I277_EXIT_PATH = freezePoints([[2.6,751],[2.6,763],[.7,774],[-7,785],[-23,793],[-46,796],[-88,796]]);
export const I277_RETURN_PATH = freezePoints([[-89,813],[-55,813],[-36,814],[-22,818],[-10,829],[-2,839],[2.6,850]]);
export const I277_DISTRICT_ROAD = Object.freeze({id:'9th-st', z:64,left:-150,right:140,inboundZ:67.3,outboundZ:60.7});
export const I277_CORRIDOR_GRADING = Object.freeze({minX:-100,maxX:1,minZ:746,maxZ:858});
export const I277_LINKS = Object.freeze([
  Object.freeze({id:'i77-i277-uptown',from:'scene-corridor',to:'scene-district',
    label:'I-277 · John Belk Freeway / Uptown',detail:'Take the signed Exit 9 connector to 9th Street',
    x:-86,z:796,radius:6,axis:'x',edge:-84,direction:-1,crossMin:793.35,crossMax:798.65,
    spawn:Object.freeze({x:-143,z:67.3,heading:Math.PI/2}),stage:'city',feature:'i277'}),
  Object.freeze({id:'uptown-i277-i77',from:'scene-district',to:'scene-corridor',
    label:'I-277 West · I-77 North',detail:'Follow the west end of 9th Street to the I-77 merge',
    x:-148,z:60.7,radius:6,axis:'x',edge:-146,direction:-1,crossMin:57.4,crossMax:63.9,
    spawn:Object.freeze({x:-85,z:813,heading:Math.PI/2}),stage:'corridor',feature:'i277'}),
]);
export function i277Unlocked(save) {
  const entry=save?.world?.entry;
  return entry?.mode==='free-roam'||entry?.movingDay?.firstNightClosed===true;
}
