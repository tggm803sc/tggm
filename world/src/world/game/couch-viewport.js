import { Vector4 } from 'three';

/** Rects in CSS pixels, WebGL's bottom-left origin. Any odd pixel is assigned. */
export function couchViewportRects(width,height,count){
  if(!Number.isInteger(count)||count<2||count>4||width<2||height<2)return [];
  const w=Math.floor(width/2),r=width-w,h=Math.floor(height/2),t=height-h;
  if(count===2)return [[0,0,w,height],[w,0,r,height]];
  if(count===3)return [[0,0,w,height],[w,h,r,t],[w,0,r,h]];
  return [[0,h,w,t],[w,h,r,t],[0,0,w,h],[w,0,r,h]];
}

/** Render the actual shared world through every assigned viewing camera. */
export function renderCouchView({renderer,scene,cameras,width,height,onCamera}){
  const rects=couchViewportRects(width,height,cameras.length);
  if(!rects.length)return false;
  const previousViewport=renderer.getViewport(new Vector4());
  const previousScissor=renderer.getScissor(new Vector4());
  const scissorBefore=renderer.getScissorTest();
  renderer.setScissorTest(true);
  try{
    for(const [i,[x,y,w,h]] of rects.entries()){
      const camera=cameras[i],aspect=w/h;
      if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
      renderer.setViewport(x,y,w,h);
      renderer.setScissor(x,y,w,h);
      onCamera?.(camera);
      renderer.render(scene,camera);
    }
  }finally{
    renderer.setViewport(previousViewport);
    renderer.setScissor(previousScissor);
    renderer.setScissorTest(scissorBefore);
  }
  return true;
}
