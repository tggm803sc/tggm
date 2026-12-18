/** Read-only presentation helpers. No route, control or vehicle rules live here. */
export function radarViewport(bounds, player, width, height, driving) {
  const minSpan=20, pad=14;
  const spanX=Math.max(minSpan,bounds.maxX-bounds.minX);
  const spanZ=Math.max(minSpan,bounds.maxZ-bounds.minZ);
  const local=!!player && Math.max(spanX,spanZ)>220;
  const scale=local ? Math.min(width,height)/(driving ? 136 : 88) :
    Math.min((width-pad*2)/spanX,(height-pad*2)/spanZ);
  const center=local?player:{x:bounds.minX+spanX*.5,z:bounds.minZ+spanZ*.5};
  return {
    local,scale,
    px:x=>width*.5+(x-center.x)*scale,
    py:z=>height*.5+(z-center.z)*scale,
  };
}

export function radarDrivingData(speed, fuel, street) {
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const mph=Number.isFinite(speed)?Math.round(Math.abs(speed)*2.236936):0;
  const fuelPct=Number.isFinite(fuel)?Math.round(clamp(fuel,0,100)):null;
  const boostSeconds=Number.isFinite(street?.charge)?Math.max(0,Math.round(street.charge*10)/10):null;
  return {
    mph,fuelPct,reverse:speed<-.35,boostSeconds,
    boostActive:boostSeconds!==null&&street.boosting===true,
  };
}
