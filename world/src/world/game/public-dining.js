import { box, material, signBoard } from './meshes.js';
import { AFTERLINE_MENU, LONDON_SOUTHBANK_MENU } from '../life/restaurant-meals.js';

const spaces=Object.freeze({
  afterline:{title:'AFTERLINE LOUNGE',menu:AFTERLINE_MENU,x:-6.35,z:2.4,wood:'#57272a',trim:'#d8a362',chair:'#64183b'},
  'southbank-listening-hall':{title:'SOUTHBANK CAFÉ',menu:LONDON_SOUTHBANK_MENU,x:-4.65,z:-.45,wood:'#624324',trim:'#b3a178',chair:'#295348'},
});

/** Two authored public pockets with real collision-protected seating. Neither
 * depends on a venue work/stage interaction or access to the Afterline VIP room. */
export function buildPublicDining(root,colliders,venueId){
  const design=spaces[venueId];
  if(!design)return null;
  const {x,z,menu}=design;
  const tag=venueId+'-public-dining';
  const wood=material(design.wood,{roughness:.66}), trim=material(design.trim,{metalness:.45,roughness:.35});
  const leather=material(design.chair,{roughness:.72});
  const piece=(w,h,d,mat,at)=>{
    const mesh=box(w,h,d,mat,at);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);return mesh;
  };
  const solid=(tag,x,z,w,d)=>colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,tag});
  const tableTag=tag+'-table';
  piece(1.30,.075,.88,wood,[x,.7425,z]).name=tableTag;
  piece(1.34,.028,.92,trim,[x,.721,z]);
  piece(.12,.69,.12,trim,[x,.365,z]);
  piece(.58,.042,.48,trim,[x,.021,z]);
  solid(tableTag,x,z,1.34,.92);
  const chairZ=z+.82,chairTag=tag+'-chair';
  piece(.47,.075,.44,leather,[x,.4225,chairZ]).name=chairTag;
  piece(.46,.36,.065,leather,[x,.70,chairZ+.18]);
  for(const ox of [-.175,.175])for(const oz of [-.15,.15])piece(.041,.39,.041,trim,[x+ox,.195,chairZ+oz]);
  solid(chairTag,x,chairZ,.47,.44);
  const card=signBoard(design.title,menu.map(item=>`${item.label.toUpperCase()} $${item.price}`).join(' · '),
    {width:1.17,height:.29,color:'#fff0bc',background:'#282020'});
  card.position.set(x,.925,z-.24);card.name=tag+'-menu';root.add(card);
  return Object.freeze({
    venueId,hub:menu[0].hub,offerIds:Object.freeze(menu.map(item=>item.id)),tableTag,
    seat:Object.freeze({id:chairTag,label:'dining chair',kind:'sit',context:'dining',
      x,y:.46,z:chairZ,heading:Math.PI,approachX:x,approachZ:chairZ+.78,colliderTag:chairTag}),
    order:Object.freeze({x,z:chairZ+1.38,radius:.28}),
    serving:Object.freeze({x,y:.787,z:z+.22}),
  });
}
