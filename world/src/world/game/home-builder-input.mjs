const keys=Object.freeze({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Enter:'select',Escape:'back',Backspace:'back',GoBack:'back',r:'rotate',R:'rotate','+':'zoom-in','-':'zoom-out'});
export function builderKeyAction(event){return keys[event.key]??(event.keyCode===10009?'back':null);}
export function builderGamepadActions(gamepad,previous=[]){
 const mapping={0:'select',1:'back',4:'rotate',12:'up',13:'down',14:'left',15:'right'};
 const pressed=Array.from(gamepad?.buttons??[],b=>Boolean(b.pressed));
 return {pressed,actions:Object.entries(mapping).filter(([i])=>pressed[i]&&!previous[i]).map(([,action])=>action)};
}
export function moveFocus(index,action,count,columns=1){
 if(!Number.isInteger(count)||count<1||!Number.isInteger(columns)||columns<1)return -1;
 const delta={up:-columns,down:columns,left:-1,right:1}[action]??0;
 return Math.max(0,Math.min(count-1,(Number.isInteger(index)?index:0)+delta));
}
export function builderRenderBudget(profile){
 return profile==='tv'||profile==='mobile'?{pixelRatioCap:1,shadows:false,antialias:false}:{pixelRatioCap:2,shadows:true,antialias:true};
}
