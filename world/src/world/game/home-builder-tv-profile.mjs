// Explicit opt-in profile for constrained TV browsers; desktop mirroring uses desktop rendering.
export function homeBuilderTVProfile({width=1920,height=1080,devicePixelRatio=1}={}){
 const w=Number.isFinite(width)&&width>0?width:1920;
 const h=Number.isFinite(height)&&height>0?height:1080;
 const d=Number.isFinite(devicePixelRatio)&&devicePixelRatio>0?devicePixelRatio:1;
 return Object.freeze({pixelRatio:Math.min(d,1,1280/w,720/h),targetFPS:30,shadows:false,postProcessing:false,reflectionUpdates:false,textureMaxSize:512,renderOnDemand:true});
}
