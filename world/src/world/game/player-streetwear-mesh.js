import { Vector3 } from 'three';

/**
 * Original low-poly elements on the existing articulated player scan.
 * The caller batches each color/material per joint and owns disposal.
 * Coordinates are metres in the same bind frame as the original garment.
 */
export function addStreetwearMeshes({ model, drip, groupFor, ellipsoid, tube, box, ring }) {
  const head=model.getObjectByName('Head'), spine=model.getObjectByName('Spine');
  if(head&&drip.shades?.color){
    const frame=groupFor(head,'shades-frame',drip.shades.color,{roughness:.33});
    const lens=groupFor(head,'shades-lenses',drip.shades.trim,{metalness:.12,roughness:.22});
    for(const sign of [-1,1]){
      const x=sign*.042-.008;
      box(frame,x,1.706,.083,.073,.039,.012);
      box(lens,x,1.706,.091,.061,.027,.006);
      tube(frame,[[sign*.080-.008,1.711,.080],[sign*.092-.008,1.710,.041],
        [sign*.097-.008,1.706,-.032],[sign*.092-.008,1.693,-.069]],.0038);
    }
    box(frame,-.008,1.708,.087,.02,.006,.009);
  }
  if(head&&drip.headphones?.color){
    const body=groupFor(head,'headphones',drip.headphones.color);
    const trim=groupFor(head,'headphones-caps',drip.headphones.trim,{metalness:.25,roughness:.48});
    tube(body,[[-.144,1.704,-.038],[-.135,1.785,-.04],[-.092,1.830,-.043],
      [-.008,1.848,-.045],[.078,1.831,-.043],[.120,1.785,-.04],[.134,1.704,-.038]],.011);
    for(const sign of [-1,1]){
      ellipsoid(body,-.008+sign*.122,1.694,-.039,.031,.047,.041);
      ellipsoid(trim,-.008+sign*.148,1.694,-.039,.009,.028,.028);
    }
  }
  if(spine && drip.chain?.id?.endsWith('-cuban')){
    const metal=groupFor(spine,'cuban-links',drip.chain.color,{metalness:.64,roughness:.30});
    // Two alternate elliptical axes create identifiable interlocking links.
    for(let i=0;i<13;i++){
      const t=-1+2*i/12;
      ring(metal,t*.084,1.374+t*t*.093,.105-t*t*.065,.009,.0028,
        Math.atan(t*2.1),i%2?0.88:0.15);
    }
  }
  const wrist=model.getObjectByName('LeftHand');
  if(wrist&&drip.watch?.color){
    const clasp=groupFor(wrist,'watch-band',drip.watch.color,{metalness:.46,roughness:.36});
    const face=groupFor(wrist,'watch-dial',drip.watch.trim,{metalness:.16,roughness:.26});
    const at=wrist.getWorldPosition(new Vector3());
    model.worldToLocal(at);
    // Ring around the hand joint; the rectangular face sits on its outer side.
    ring(clasp,at.x,at.y+.016,at.z,.028,.006,1.2,.35);
    box(clasp,at.x+.021,at.y+.015,at.z+.017,.033,.033,.016);
    box(face,at.x+.021,at.y+.015,at.z+.026,.025,.023,.004);
  }
  if(drip.bottom?.id?.endsWith('-cargo')){
    for(const [key,sign] of [['LeftUpLeg',1],['RightUpLeg',-1]]){
      const leg=model.getObjectByName(key);
      if(!leg)continue;
      const pouch=groupFor(leg,'cargo-'+key,drip.bottom.color);
      const seam=groupFor(leg,'cargo-trim-'+key,drip.bottom.trim);
      const hip=leg.getWorldPosition(new Vector3());
      model.worldToLocal(hip);
      box(pouch,hip.x+sign*.072,hip.y-.18,hip.z+.015,.055,.115,.084);
      box(seam,hip.x+sign*.094,hip.y-.136,hip.z+.017,.016,.016,.089);
    }
  }
  if(spine&&drip.top?.id==='808-tee'){
    const logo=groupFor(spine,'studio-tee-graphic',drip.top.trim);
    for(let i=0;i<3;i++)box(logo,.014*(i-1),1.31,.102,.007,.025+i*.007,.006);
  }
}
