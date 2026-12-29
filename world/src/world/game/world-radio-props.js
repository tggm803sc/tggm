import * as THREE from 'three';

// The actual Chester radio receiver sits on the living bookcase's low shelf.
// Its mesh and audio/interaction anchor are authored together in family-local coordinates.
export const FAMILY_RADIO_SHELF=Object.freeze({x:-4.56,y:.575,z:6.74,heading:Math.PI});

/** Small decor anchored to the existing game coordinates. The playback
 * transport is shared; speakers only publish a listening position and LED. */
export function mountWorldRadioProps(root,{sceneId,familyZ=0,courts=[]}={}){
  if(!root)return [];
  const indoor=sceneId==='scene-family-home'||sceneId==='scene-neighborhood';
  const appartement=sceneId==='scene-apartments';
  const points=[
    ...(indoor?[{id:'chester-speaker',zone:'house',x:FAMILY_RADIO_SHELF.x,z:FAMILY_RADIO_SHELF.z+familyZ,y:FAMILY_RADIO_SHELF.y,heading:FAMILY_RADIO_SHELF.heading,label:'Family Bluetooth speaker'}]:[]),
    ...(appartement?[{id:'2b-speaker',zone:'house',x:12.35,z:4.6,y:.12,label:'2B Bluetooth speaker'}]:[]),
    ...courts.filter(c=>c.kind==='court').map(c=>({id:c.id+'-boombox',zone:'court',
      x:c.x+1.7,z:c.z-1.9,y:.08,label:'Court boombox'})),
  ];
  if(!points.length)return [];
  const caseMaterial=new THREE.MeshStandardMaterial({color:'#252b33',roughness:.8,metalness:.12});
  const cone=new THREE.MeshStandardMaterial({color:'#16171b',roughness:.86});
  const trim=new THREE.MeshStandardMaterial({color:'#747f8f',roughness:.49,metalness:.22});
  return points.map(point=>{
    const speaker=new THREE.Group();
    speaker.name=point.id;
    const stand=new THREE.Mesh(new THREE.BoxGeometry(.81,.14,.33),caseMaterial);
    stand.position.y=.07;
    const body=new THREE.Mesh(new THREE.BoxGeometry(.72,.30,.28),caseMaterial);
    body.position.y=.28;
    speaker.add(stand,body);
    for(const x of [-.19,.19]){
      const ring=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.018,14),trim);
      ring.rotation.x=Math.PI/2;ring.position.set(x,.28,.146);
      const woofer=new THREE.Mesh(new THREE.CylinderGeometry(.079,.079,.02,12),cone);
      woofer.rotation.x=Math.PI/2;woofer.position.set(x,.28,.162);
      speaker.add(ring,woofer);
    }
    const marker=new THREE.MeshBasicMaterial({color:'#394651',toneMapped:false});
    const led=new THREE.Mesh(new THREE.BoxGeometry(.075,.021,.008),marker);
    led.position.set(0,.31,.149);speaker.add(led);
    speaker.position.set(point.x,point.y,point.z);speaker.rotation.y=point.heading??0;root.add(speaker);
    return {...point,radius:1.35,range:8.5,setPlaying(value){marker.color.set(value?'#79e6bc':'#394651');}};
  });
}
