/** Fictional authored game parcel adjoining the existing US 321 Business
 * Columbia Street segment. The imported road and legacy Meridian Yard stay put. */
import { box, material, readableSignMaterial } from './meshes.js';
import { addMotorsYard } from './motors-yard.js';
import { PlaneGeometry, Mesh } from 'three';

import { CHESTER_MOTORS_YARD } from '../life/chester-motors-yard-layout.js';

export function mountChesterMotorsYard(info) {
  const dz=Number(info?.street?.root?.position.z)||0;
  const base=CHESTER_MOTORS_YARD;
  const bay={...base,z:base.z+dz};
  const deck=material('#393d42',{roughness:.95});
  const pad=box(32,.09,25,deck,[-166,-.039,-117.5+dz]);
  pad.name='chester-us321-motors-yard-apron';
  info.root.add(pad);
  info.grounds.push({tag:pad.name,minX:-182,maxX:-150,minZ:-130+dz,maxZ:-105+dz,top:.006,y:.006});
  // Connect to Columbia without replacing the road or disrupting its race gates.
  const road={x:-188.45,z:-99}, apron={x:-175,z:-109};
  const approach=box(6,.085,Math.hypot(apron.x-road.x,apron.z-road.z)+2,deck,
    [(apron.x+road.x)/2,-.023,(apron.z+road.z)/2+dz]);
  approach.rotation.y=Math.atan2(apron.x-road.x,apron.z-road.z);
  approach.name='chester-us321-motors-yard-driveway';
  info.root.add(approach);
  const marker=new Mesh(new PlaneGeometry(3.6,.86),readableSignMaterial('TGG MOTORS YARD\nUS 321 BUSINESS',
    {bg:'#1c252e',fg:'#ffcb77',width:512,height:130}));
  marker.position.set(-178,1.7,-108+dz);
  marker.rotation.y=-.58;
  info.root.add(marker);
  const shop=addMotorsYard(info,bay);
  if (shop) info.map={...info.map,zones:[...(info.map?.zones||[]),
    {x:shop.x,z:shop.z,r:3,label:shop.label+' · US 321 Business'}]};
  return shop;
}
