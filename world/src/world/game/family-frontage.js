/** Original, single-draw frontage for the Moving Day house.
 * Exterior relief stays on the street side of the wall; the existing
 * floor, door, and walkable porch dimensions remain authoritative.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, material } from './meshes.js';
import { STACKHOUSE_PORCH_SUPPORTS } from './stackhouse-porch-foot.js';
import { buildPassageDoor } from './door-system.js';
import { SOUTH_LIVING_WINDOW } from './home-living-finish.js';

const PANEL = ['#c3b7a1', '#b9ac95', '#b1a68e', '#cbc0aa'];
const TRIM = '#e2d8bd';
const SHADOW = '#5b554c';
const STONE = ['#79675b', '#8c7968', '#74695e', '#968273'];
const ROOF = ['#414647', '#373d40', '#484d4e'];
export const FRONTAGE_SEGMENTS = Object.freeze([
  Object.freeze({ min:-9.15, max:-0.90, window: SOUTH_LIVING_WINDOW }),
  Object.freeze({ min:0.90, max:9.09, window: Object.freeze({ x:5, y:1.60, width:1.40, height:1.10 }) }),
]);

function painted(geometry, swatch) {
  const c = new THREE.Color(swatch);
  const rgb = new Float32Array(geometry.attributes.position.count * 3);
  for (let i=0; i<rgb.length; i+=3) c.toArray(rgb,i);
  geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  return geometry;
}

export function buildFamilyFrontage() {
  const parts=[];
  const part=(w,h,d,x,y,z,color,roll=0)=>{
    if (w<=0.005) return;
    const g=new THREE.BoxGeometry(w,h,d);
    if (roll) g.rotateZ(roll);
    g.translate(x,y,z);
    parts.push(painted(g,color));
  };
  const face=7.29;
  for (const { min, max, window:win } of FRONTAGE_SEGMENTS) {
    const left=win.x-win.width/2, right=win.x+win.width/2;
    for(let row=0;row<13;row++){
      const y=.72+.165*row;
      const openings=y+.083>win.y-win.height/2-.045 && y-.083<win.y+win.height/2+.045;
      for(const [a,b] of openings?[[min,left-.062],[right+.062,max]]:[[min,max]]){
        part(b-a,.161,.048,(a+b)/2,y,face,PANEL[(row*7+Math.floor(a+10))%PANEL.length]);
        part(b-a,.022,.014,(a+b)/2,y-.069,face+.027,SHADOW);
      }
    }
    part(max-min,.052,.10,(min+max)/2,.595,face,TRIM);
    for(let row=0;row<4;row++) {
      const bricks=Math.ceil((max-min)/.78);
      for(let i=0;i<bricks;i++){
        const a=Math.max(min,min+(i-.5*(row%2))*(max-min)/bricks);
        const b=Math.min(max,min+(i+1-.5*(row%2))*(max-min)/bricks);
        part(b-a-.013,.115,.07,(a+b)/2,.096+row*.126,face+.012,STONE[(i*7+row)%4]);
      }
    }
    // Exterior glazing relief aligned to the corresponding inside window,
    // not an extra opening in the movement shell.
    part(win.width+.12,win.height+.12,.066,win.x,win.y,face+.01,SHADOW);
    for(const sx of [-1,1]) for(const sy of [-1,1]){
      part(win.width/2-.056,win.height/2-.052,.025,
        win.x+sx*win.width/4,win.y+sy*win.height/4,face+.058,
        sy>0 ? '#557079' : '#354c52');
    }
    for(const dx of [-win.width/2,0,win.width/2])
      part(.046,win.height+.04,.042,win.x+dx,win.y,face+.071,TRIM);
    for(const dy of [-win.height/2,0,win.height/2])
      part(win.width+.08,.048,.044,win.x,win.y+dy,face+.07,TRIM);
    part(win.width+.22,.075,.17,win.x,win.y-win.height/2-.07,face+.064,TRIM);
  }
  // Door surround stays outside the door swing. One welcome mat is only
  // a few millimetres above the existing landing, with no new collider.
  for(const x of [-.94,.94]) part(.08,2.18,.075,x,1.09,face+.035,TRIM);
  part(1.96,.10,.092,0,2.23,face+.035,TRIM);
  part(.84,.006,.43,0,.124,7.91,'#645045');
  for(let i=0;i<9;i++) part(.814,.001,.015,0,.128,7.726+i*.045,'#8e7454');

  // Mortar lines and slim nosing produce visible depth without changing
  // the height of the two existing porch surfaces.
  for(let i=-2;i<=2;i++) part(.007,.003,2.17,i*1.18,.121,8.30,'#4b4740');
  part(5.90,.003,.009,0,.121,8.35,'#4b4740');
  part(6,.035,.035,0,.082,9.39,'#a19a87');
  part(6,.025,.035,0,.025,9.84,'#8e8676');

  const support=STACKHOUSE_PORCH_SUPPORTS;
  for(const x of support.x){
    part(support.w,.17,support.d,x,.205,support.z,STONE[1]);
    part(.23,.12,.23,x,.35,support.z,TRIM);
    part(.16,2.08,.16,x,1.47,support.z,TRIM);
    part(.23,.10,.23,x,2.48,support.z,TRIM);
  }
  part(6.02,.18,2.25,0,2.58,8.37,TRIM);
  const run=3.15, rise=.91, span=Math.hypot(run,rise);
  for(const s of [-1,1]){
    const roll=-s*Math.atan2(rise,run);
    part(span,.115,2.56,s*run/2,2.715+rise/2,8.44,ROOF[0],roll);
    part(span,.132,.08,s*run/2,2.715+rise/2,9.73,TRIM,roll);
    for(let row=0;row<6;row++){
      const t=(row+.5)/6, x=s*run*t, y=2.79+rise*(1-t);
      for(let seg=0;seg<4;seg++) part(span/6-.006,.024,.630,x,y,7.49+seg*.633,ROOF[(row+seg)%3],roll);
    }
  }
  part(.17,.10,2.61,0,3.679,8.44,ROOF[1]);
  for(let row=0;row<8;row++){
    const y=2.69+.11*row, width=6.1*(1-(y-2.67)/.96);
    part(width,.113,.075,0,y,9.64,PANEL[row%4]);
  }
  for(const x of [-1.30,1.30]){
    part(.13,.22,.07,x,1.93,face+.05,'#393831');
    part(.127,.20,.14,x,1.93,face+.13,'#d7b990');
    for(const yy of [1.80,2.06]) part(.18,.044,.16,x,yy,face+.13,'#393831');
    for(const xx of [-.062,.062]) part(.016,.24,.151,x+xx,1.93,face+.13,'#393831');
  }
  const g=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.91 }));
  mesh.name='family-frontage-batched';
  mesh.receiveShadow=true;
  return mesh;
}

/** Canonical visible Stackhouse porch, in the shared Chester world frame.
 * Does not own any physics, doors or scene lifetime. Each region gets a fresh
 * resource instance so disposing the other scene cannot delete its geometry. */
export function buildStackhousePorch() {
  const group = new THREE.Group();
  group.name = 'stackhouse-canonical-porch';
  const landing = box(6, 0.12, 2.4, material('#898574', { roughness: 0.95 }), [0, 0.06, 8.2]);
  landing.name = 'stackhouse-porch-landing';
  const step = box(6, 0.12, 0.5, material('#797568', { roughness: 0.95 }), [0, -0.02, 9.6]);
  step.name = 'stackhouse-porch-step';
  group.add(landing, step, buildFamilyFrontage());
  for (const mesh of group.children) mesh.userData.keep = true;
  return group;
}

/** The street only needs the closed visual leaf; the home still owns its real
 * movement/physics and the normal automatic open radius. */
export function buildStackhouseFrontDoor(open = 1) {
  return buildPassageDoor({
    id: 'chester-front', x: 0.85, z: 7.15, heading: Math.PI, width: 1.7, hingeSide: -1, open,
  });
}
