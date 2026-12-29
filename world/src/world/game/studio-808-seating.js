/** Original Studio 808 couch family, from the authored Blender dimensions.
 * Both runtime layouts preserve the desk, booth, coffee table, and route rings.
 * Coordinates are metres; authoring Y is converted to world -Z. */
const PLACEMENT=Object.freeze({
  mission:{main:[5.35,-4.6,1],rear:[-2.5,-5.15,1]},
  venue:{main:[9,4.4,-1],rear:[-2.5,7.2,-1]},
});
const mainSeats=[
  [-.4,-.08,-.32,-1.15,0,-1,'main-0','sectional-main'],
  [.4,-.08,.4,-1.15,0,-1,'main-1','sectional-main'],
  [1.2,-.08,1.2,-1.15,0,-1,'main-2','sectional-main'],
  [-1.23,-.95,.05,-.95,1,0,'return-0','sectional-return'],
  [-1.23,-1.82,.05,-1.82,1,0,'return-1','sectional-return'],
];
const rearSeats=[-.345,.345].map((x,i)=>[x,-.08,x,-1.15,0,-1,'rear-'+i,'rear-loveseat']);
const point=([x,z,sign],ax,ay)=>[x+sign*ax,z-sign*ay];
export function mountStudioSeating({variant,colliders,round,contact,leather,cushion,piping,feet}){
  const placement=PLACEMENT[variant];
  if(!placement)throw new RangeError('Unknown studio seating layout');
  const seats=[];
  function asset(origin,rows,build){
    const piece=(name,pos,size,material,bevel)=>{
      const [x,z]=point(origin,pos[0],pos[1]);
      return round(size[0],size[2],size[1],x,pos[2],z,material,'studio-808-'+name,bevel);
    };
    const solid=(tag,x0,x1,y0,y1)=>{
      const [a,b]=point(origin,x0,y0),[c,d]=point(origin,x1,y1);
      colliders.push({minX:Math.min(a,c),maxX:Math.max(a,c),minZ:Math.min(b,d),maxZ:Math.max(b,d),tag});
    };
    build(piece,solid);
    for(const [x,y,ax,ay,fx,fy,id,tag] of rows){
      const [sx,sz]=point(origin,x,y),[approachX,approachZ]=point(origin,ax,ay);
      seats.push({id:'studio-808-'+id,label:id.startsWith('rear')?'rear couch':'wraparound couch',kind:'sit',
        x:sx,z:sz,y:.56,heading:Math.atan2(origin[2]*fx,-origin[2]*fy),approachX,approachZ,colliderTag:tag});
    }
  }
  asset(placement.main,mainSeats,(p,solid)=>{
    solid('sectional-main',-1.8,1.8,-.5,.5);solid('sectional-return',-1.8,-.8,-2.3,-.5);
    p('sectional-main',[0,0,.23],[3.6,1,.32],leather,.085);
    p('sectional-return',[-1.3,-1.4,.23],[1,1.8,.32],leather,.085);
    for(const [i,x] of [-1.2,-.4,.4,1.2].entries()){
      p('sectional-cushion-'+i,[x,-.08,.46],[.77,.73,.2],cushion,.07);
      p('sectional-back-'+i,[x,.36,.75],[.77,.24,.55],leather,.065);
      p('sectional-seam-'+i,[x,-.448,.47],[.66,.015,.012],piping,.004);
    }
    for(const [i,y] of [-.95,-1.82].entries()){
      p('sectional-return-cushion-'+i,[-1.23,y,.46],[.73,.83,.20],cushion,.07);
      p('sectional-return-back-'+i,[-1.66,y,.75],[.24,.83,.55],leather,.065);
      p('sectional-return-seam-'+i,[-.856,y,.47],[.015,.72,.012],piping,.004);
    }
    p('sectional-corner',[-1.66,-.02,.75],[.24,.92,.55],leather,.06);
    p('sectional-arm',[1.68,-.02,.62],[.22,.96,.39],leather,.07);
    p('sectional-return-arm',[-1.3,-2.18,.62],[.96,.22,.39],leather,.07);
    for(const [i,[x,y]] of [[-1.6,.35],[1.6,.35],[1.6,-.35],[-.95,-.35],[-1.6,-2.15],[-1,-2.15]].entries())
      p('sectional-foot-'+i,[x,y,.07],[.12,.12,.14],feet,.015);
    contact(placement.main[0],placement.main[1],4.2,1.65);
    const [rx,rz]=point(placement.main,-1.3,-1.4);contact(rx,rz,1.6,2.35);
  });
  asset(placement.rear,rearSeats,(p,solid)=>{
    solid('rear-loveseat',-.825,.825,-.5,.5);
    buildStudioRearLoveseatParts(p,{leather,cushion,piping,feet});
    contact(placement.rear[0],placement.rear[1],2.25,1.65);
  });
  return seats;
}

/** The approved ready-to-place rear couch is shared with native Build / Buy.
 * World transforms and collision ownership stay with each caller. */
export const STUDIO_REAR_LOVESEAT=Object.freeze({id:'tgg-studio-808-rear-loveseat',w:1.65,d:1,h:1.025,seatY:.56,seatX:.345,seatZ:.08});
export function buildStudioRearLoveseatParts(p,{leather,cushion,piping,feet}){
    p('rear-loveseat',[0,0,.23],[1.65,1,.32],leather,.085);
    for(const [i,x] of [-.345,.345].entries()){
      p('rear-cushion-'+i,[x,-.08,.46],[.665,.73,.2],cushion,.065);
      p('rear-back-'+i,[x,.36,.75],[.665,.24,.55],leather,.06);
      p('rear-seam-'+i,[x,-.448,.47],[.56,.015,.012],piping,.004);
    }
    for(const [i,x] of [-.715,.715].entries())p('rear-arm-'+i,[x,-.02,.62],[.22,.96,.39],leather,.07);
    for(const [i,[x,y]] of [[-.68,.35],[.68,.35],[-.68,-.35],[.68,-.35]].entries())
      p('rear-foot-'+i,[x,y,.07],[.12,.12,.14],feet,.015);
}
