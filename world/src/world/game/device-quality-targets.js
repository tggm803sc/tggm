/** Output ceilings, not benchmark claims. Never raise the device's native DPR. */
export const DEVICE_QUALITY_TARGETS=Object.freeze({
  desktop:Object.freeze({longEdge:2560,shortEdge:1440,frameRate:60,defaultDraw:220}),
  mobile:Object.freeze({longEdge:1920,shortEdge:1080,frameRate:30,defaultDraw:130}),
});
export function cappedBackBufferRatio({width,height,ratio,mobile}){
  const target=mobile?DEVICE_QUALITY_TARGETS.mobile:DEVICE_QUALITY_TARGETS.desktop;
  const w=Math.max(1,Number(width)||1),h=Math.max(1,Number(height)||1);
  return Math.min(Math.max(.0001,Number(ratio)||1),target.longEdge/Math.max(w,h),target.shortEdge/Math.min(w,h));
}
