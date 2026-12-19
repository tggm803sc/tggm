export const I85_SCENE='scene-i85-exit13';
const path=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
const point=(x,z,heading)=>Object.freeze({x,z,heading});
const width=7.6;
export const EXIT13_CORRIDOR_OUT=path([2.6,855],[2.6,866],[.2,874],[-8,882],[-20,888],[-37,891],[-58,891],[-77,891]);
export const EXIT13_CORRIDOR_IN=path([79,895],[64,895],[53,891],[43,880],[36,867],[29,854],[25.4,840],[25.4,823]);
export const I85_WEST=path([34,13],[13,13],[-45,13],[-115,13],[-176,13],[-221,13]);
export const I85_EAST=path([-221,-9],[-176,-9],[-115,-9],[-45,-9],[13,-9],[34,-9]);
export const I85_TURN=path([-221,11],[-231,9],[-237,4],[-236,-3],[-230,-7],[-221,-7]);
export const I85_LINKS=Object.freeze([
  Object.freeze({id:'i77-exit13-i85',from:'scene-corridor',to:I85_SCENE,
    label:'Exit 13 · I-85 South',detail:'Follow the signed ramp toward Gastonia',
    x:-66,z:891,radius:7,axis:'x',edge:-65,direction:-1,crossMin:891-width/2,crossMax:891+width/2,
    spawn:point(27,15.35,-Math.PI/2),stage:'corridor',feature:'i85'}),
  Object.freeze({id:'i85-exit38-i77',from:I85_SCENE,to:'scene-corridor',
    label:'Exit 38 · I-77 South',detail:'Follow the eastbound ramp toward Rock Hill',
    x:24,z:-9,radius:9,axis:'x',edge:24,direction:1,crossMin:-14.5,crossMax:-3.5,
    spawn:point(74,895,-Math.PI/2),stage:'corridor',feature:'i85',destination:'chester'}),
]);
