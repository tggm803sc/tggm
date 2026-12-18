/** Read-only presentation helpers. No route, control or vehicle rules live here. */
export function radarViewport(bounds, player, width, height, driving) {
  const minSpan=20, pad=14;
  const spanX=Math.max(minSpan,bounds.maxX-bounds.minX);
  const spanZ=Math.max(minSpan,bounds.maxZ-bounds.minZ);
  const local=!!player && Math.max(spanX,spanZ)>220;
  const scale=local ? Math.min(width,height)/(driving ? 136 : 88) :
    (Math.min(width,height)-pad*2) / Math.hypot(spanX,spanZ);
  const center=local?player:{x:bounds.minX+spanX*.5,z:bounds.minZ+spanZ*.5};
  return {
    local,scale,
    px:x=>width*.5+(x-center.x)*scale,
    py:z=>height*.5+(z-center.z)*scale,
  };
}

export function radarDrivingData(speed, fuel, street, direction) {
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const mph=Number.isFinite(speed)?Math.round(Math.abs(speed)*2.236936):0;
  const fuelPct=Number.isFinite(fuel)?Math.round(clamp(fuel,0,100)):null;
  const boostSeconds=Number.isFinite(street?.charge)?Math.max(0,Math.round(street.charge*10)/10):null;
  const reverse = direction === 'R' || (!direction && speed < -.35);
  // The powertrain does not expose physical gear ratios. Render a stable
  // six-speed display tier from the live motion, without changing physics.
  const forwardBands = [11, 26, 43, 62, 85];
  const gear = reverse ? 'R' : direction !== 'D' && mph === 0 ? 'N' :
    `D${1 + forwardBands.filter(threshold => mph >= threshold).length}`;
  return {
    mph,fuelPct,gear,reverse,boostSeconds,
    boostMax:Math.max(3,boostSeconds??0),
    boostActive:boostSeconds!==null&&street.boosting===true,
  };
}
