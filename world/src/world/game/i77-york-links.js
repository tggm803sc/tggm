import { box, material, readableSignMaterial } from './meshes.js';
import { addSignedRoadRibbon } from './exit13-i85.js';
import { YORK_I77_EXITS } from '../data/i77-york-links.js';

export function mountYorkExits(root,{roadMat,grounds}) {
  const roads=[];
  const steel=material('#6e767b'),wall=material('#a79278'),roof=material('#454948'),light=material('#d8bf8b',{emissive:'#74512a',emissiveIntensity:.4});
  function sign(text,x,z,heading,tag) {
    root.add(box(.17,3.9,.17,steel,[x,1.95,z]));
    const panel=box(7.1,1.7,.13,readableSignMaterial(text,{bg:'#1c5135'}),[x,4.08,z]);
    panel.name=tag;panel.userData.tggSignText=text;panel.rotation.y=heading;root.add(panel);
  }
  for(const e of YORK_I77_EXITS){
    addSignedRoadRibbon(root,roads,grounds,roadMat,{path:e.depart,width:7.7,label:e.label,skipStart:9});
    addSignedRoadRibbon(root,roads,grounds,roadMat,{path:e.local,width:9.1,label:e.id+' local turnaround'});
    addSignedRoadRibbon(root,roads,grounds,roadMat,{path:e.rejoin,width:7.7,label:e.end,skipEnd:8});
    const isEast=e.direction>0;
    sign('EXIT '+e.number+'\n'+(isEast?'SC-160 · FORT MILL':'SC-122 · DAVE LYLE BLVD'),...e.sign,isEast?0:Math.PI,'i77-'+e.id+'-exit');
    sign(isEast?'SC-160 LOCAL\nI-77 SOUTH RETURN':'DAVE LYLE BLVD\nI-77 NORTH RETURN',
      isEast?94:-76,isEast?733:417,isEast?-Math.PI/2:Math.PI/2,'i77-'+e.id+'-return');
    // Low roadside structure sits outside both ramp and turning envelopes.
    const x=isEast?111:-83,z=isEast?738:405;
    root.add(box(13,3.55,9,wall,[x,1.78,z]),box(13.9,.4,9.8,roof,[x,3.75,z]),
      box(1.8,1.65,.07,light,[x,1.6,z+(isEast?-4.52:4.52)]));
  }
  return roads;
}
