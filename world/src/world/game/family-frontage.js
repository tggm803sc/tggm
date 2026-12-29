/** Original, single-draw frontage for the Moving Day house.
 * Exterior relief stays on the street side of the wall; the existing
 * floor, door, and walkable porch dimensions remain authoritative.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batchStaticScene } from './static-batch.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { FAMILY_SISTER_ROOM, FAMILY_LIVING_WING } from '../life/chester-property-layout.js';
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

export function buildFamilyFrontage({ closedWindows = true } = {}) {
  const parts=[];
  const part=(w,h,d,x,y,z,color,roll=0)=>{
    if (w<=0.005) return;
    const g=new THREE.BoxGeometry(w,h,d);
    if (roll) g.rotateZ(roll);
    g.translate(x,y,z);
    parts.push(painted(projectChesterUV(g, 1.75, .92),color));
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
    if (closedWindows) {
      part(win.width+.12,win.height+.12,.066,win.x,win.y,face+.01,SHADOW);
      for(const sx of [-1,1]) for(const sy of [-1,1]){
        part(win.width/2-.056,win.height/2-.052,.025,
          win.x+sx*win.width/4,win.y+sy*win.height/4,face+.058,
          sy>0 ? '#557079' : '#354c52');
      }
    }
    for(const dx of [-win.width/2,0,win.width/2])
      part(.046,win.height+.04,.042,win.x+dx,win.y,face+.071,TRIM);
    for(const dy of [-win.height/2,0,win.height/2])
      part(win.width+.08,.048,.044,win.x,win.y+dy,face+.07,TRIM);
    part(win.width+.22,.075,.17,win.x,win.y-win.height/2-.07,face+.064,TRIM);
  }
  // Inboard porch openings stay entirely clear. Only the short outside
  // returns receive fluted trim, rather than rails across the stepping path.
  for (const x of [-2.60,2.60]) {
    for (const dx of [-.06,.06]) part(.021,1.80,.023,x+dx,1.49,9.291,'#bab29b');
    part(.33,.08,.34,x,.29,9.20,'#c2b8a1');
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

  for(const x of [-2.6,2.6]){
    part(.32,.17,.31,x,.205,9.2,STONE[1]);
    part(.23,.12,.23,x,.35,9.2,TRIM);
    part(.16,2.08,.16,x,1.47,9.2,TRIM);
    part(.23,.10,.23,x,2.48,9.2,TRIM);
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
  // The new rear bedroom belongs to the same house. Add its exterior
  // finish to the existing single frontage draw, cutting the actual north
  // window opening rather than covering the glazing with an opaque sheet.
  const annex=FAMILY_SISTER_ROOM;
  const west=annex.minX-.17,east=annex.maxX+.17,north=annex.minZ-.17;
  // These strips lie flush on an already-solid wall, so back/side faces
  // are never visible. Exterior-only planes retain the siding silhouette,
  // row relief gaps and UV/finish while spending only two triangles each.
  const sidingFace=(w,h,x,y,z,color,rotation)=>{
    const g=new THREE.PlaneGeometry(w,h).rotateY(rotation).translate(x,y,z);
    parts.push(painted(projectChesterUV(g,1.75,.92),color));
  };
  const rear=annex.maxZ;
  for(const x of [west,east]){
    part(.04,.48,rear-north,x,.24,(rear+north)*.5,STONE[1]);
    for(let row=0;row<12;row++){
      const y=.575+row*.181;
      sidingFace(rear-north,.176,x+(x===west?-.019:.019),y,(rear+north)*.5,PANEL[row%4],x===west?-Math.PI/2:Math.PI/2);
    }
  }
  const wx=-2.15, wl=wx-1.35/2-.025, wr=wx+1.35/2+.025;
  const winLow=1.77-.95/2-.025,winHigh=1.77+.95/2+.025;
  part(east-west,.48,.04,(east+west)*.5,.24,north,STONE[1]);
  for(let row=0;row<12;row++){
    const y=.575+row*.181;
    const cuts=y+.088>winLow&&y-.088<winHigh?[[west,wl],[wr,east]]:[[west,east]];
    for(const [a,b] of cuts)sidingFace(b-a,.176,(a+b)*.5,y,north-.02,PANEL[(row+1)%4],Math.PI);
  }
  for(const x of [wl,wr])part(.065,winHigh-winLow+.10,.055,x,1.77,north-.02,TRIM);
  for(const y of [winLow,winHigh])part(wr-wl+.13,.065,.055,wx,y,north-.02,TRIM);
  part(wr-wl+.20,.065,.12,wx,winLow-.045,north-.035,TRIM);
  const g=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({ map:chesterFinish('wornPaint'), vertexColors:true,roughness:.91 }));
  mesh.name='family-frontage-batched';
  mesh.receiveShadow=true;
  return mesh;
}


/** Identical pitched roof in the playable interior and its outdoor view.
 * No new solid or camera volume: the established shell solves the camera. */
export function buildStackhouseRoof({wing=FAMILY_LIVING_WING}={}) {
  const root = new THREE.Group();
  root.name = 'stackhouse-residential-roof';
  const h = 2.89, rise = 2.45, run = 7.60;
  const shingle = new THREE.MeshStandardMaterial({map:chesterFinish('shingles'),roughness:.98});
  const brick = new THREE.MeshStandardMaterial({map:chesterFinish('brick'),roughness:.95});
  const gable = new THREE.MeshStandardMaterial({map:chesterFinish('clapboard'),color:'#b5a589',roughness:.94});
  const fascia = gable;
  const add = (g, m, x,y,z, pitch=0) => {
    const mesh = new THREE.Mesh(g,m);
    mesh.position.set(x,y,z);
    mesh.rotation.x = pitch;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  for (const side of [-1,1]) {
    const geometry = new THREE.BoxGeometry(19.1,.15,Math.hypot(run,rise));
    projectChesterUV(geometry,1.26,1.25,'y');
    add(geometry,shingle,0,h+rise*.5,side*run*.5,side*Math.atan2(rise,run));
    add(new THREE.BoxGeometry(19.17,.19,.13),fascia,0,h-.045,side*run);
  }
  add(projectChesterUV(new THREE.BoxGeometry(19.17,.12,.24),1.26,1.25),shingle,0,h+rise,0);
  const end = new THREE.Shape();
  end.moveTo(-7.12,0);
  end.lineTo(7.12,0);
  end.lineTo(0,rise);
  end.closePath();
  for(const side of [-1,1]) {
    const g=projectChesterUV(new THREE.ShapeGeometry(end),2,1.35,'z');
    const mesh=add(g,gable,side*9.16,h,0);
    mesh.rotation.y=side*Math.PI*.5;
  }
  // Continuous south roof plane over the west living wing. Reuse the
  // house shingle, clapboard, trim and foundation batches at metre-scaled UV.
  const west=wing.minX-.45, seam=-19.1/2, zn=wing.minZ-.35,zs=run;
  const roofY=z=>h+rise*(1-z/run);
  const cx=(west+seam)*.5,cz=(zn+zs)*.5,depth=zs-zn;
  const pitch=Math.atan2(rise,run);
  add(projectChesterUV(new THREE.BoxGeometry(seam-west,.15,depth/Math.cos(pitch)),1.26,1.25,'y'),
    shingle,cx,roofY(cz),cz,pitch).userData.familyLivingOwner='wing-roof-plane';
  add(new THREE.BoxGeometry(seam-west,.19,.13),fascia,cx,h-.045,zs).userData.familyLivingOwner='wing-roof-fascia';
  const x0=wing.minX-.315,x1=wing.maxX-.15,z0=wing.minZ-.165,z1=wing.maxZ+.315;
  // Outer skin only. No interior-facing duplicate planes or extra draws.
  let wingFace=0;
  const sidingFace=(a,b,topA,topB,mat,bottom=0)=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([
      a[0],bottom,a[1], b[0],bottom,b[1], b[0],topB,b[1], a[0],topA,a[1]],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(8),2));
    g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();
    projectChesterUV(g,2,1.35);
    add(g, mat,0,0,0).userData.familyLivingOwner='wing-skin-'+wingFace++;
  };
  sidingFace([x0,z0],[x0,z1],roofY(z0)-.08,roofY(z1)-.08,gable,.02);
  sidingFace([x1,z0],[x0,z0],roofY(z0)-.08,roofY(z0)-.08,gable,.02);
  sidingFace([x0,z1],[x1,z1],roofY(z1)-.08,roofY(z1)-.08,gable,.02);
  sidingFace([x0-.008,z0],[x0-.008,z1],.48,.48,brick);
  sidingFace([x1,z0-.008],[x0,z0-.008],.48,.48,brick);
  sidingFace([x0,z1+.008],[x1,z1+.008],.48,.48,brick);
  add(projectChesterUV(new THREE.BoxGeometry(.74,2.0,.79),.85,.52),brick,5.85,4.75,-2.0);
  add(new THREE.BoxGeometry(.92,.12,.98),fascia,5.85,5.78,-2.0);
  // Keep local roof batches together through the larger room batching pass.
  batchStaticScene(root);
  return root;
}

// Rear addition shared by the interior and street counterpart. The street
// shell is opaque; the actual house scene supplies its own walkable walls.
export function buildSisterAnnexRoof({street=false}={}){
  const r=FAMILY_SISTER_ROOM,root=new THREE.Group();root.name='family-sister-annex-exterior';
  const w=r.maxX-r.minX,d=r.maxZ-r.minZ,cx=(r.minX+r.maxX)/2,cz=(r.minZ+r.maxZ)/2;
  const shingle=new THREE.MeshStandardMaterial({map:chesterFinish('shingles'),roughness:.96});
  const siding=new THREE.MeshStandardMaterial({map:chesterFinish('clapboard'),color:'#bcb09b',roughness:.91});
  const trim=new THREE.MeshStandardMaterial({color:'#d6c9ad',roughness:.78});
  const add=(w,h,d,x,y,z,mat,name,tilt=0)=>{
    const mesh=new THREE.Mesh(projectChesterUV(new THREE.BoxGeometry(w,h,d),1.75,1.25),mat);
    mesh.position.set(x,y,z);mesh.rotation.x=tilt;mesh.name=name;mesh.receiveShadow=true;root.add(mesh);
  };
  if(street){
    add(w+.3,2.75,d+.3,cx,1.375,cz,siding,'sister-annex-body');
    add(1.45,1.06,.065,-2.15,1.77,r.minZ-.18,trim,'sister-annex-window-frame');
    add(1.31,.91,.07,-2.15,1.77,r.minZ-.23,new THREE.MeshStandardMaterial({color:'#596d73',roughness:.2,metalness:.2}),'sister-annex-window');
  }
  // Slight shed pitch, attached under the original rear eave.
  add(w+.48,.16,Math.hypot(d+.42,.48),cx,3.08,cz,shingle,'sister-annex-shingle-roof',-.12);
  add(w+.48,.21,.1,cx,2.80,r.minZ-.22,trim,'sister-annex-fascia');
  add(.1,.19,d+.4,r.minX-.2,3.0,cz,trim,'sister-annex-fascia',-.12);
  add(.1,.19,d+.4,r.maxX+.2,3.0,cz,trim,'sister-annex-fascia',-.12);
  batchStaticScene(root);return root;
}
