// Compressed original layout with South Carolina route identities from the
// SCDOT Interstate Plan, p. 69. +Z is north in the corridor's local frame.
export const SOUTHERN_I77='scene-i77-southern';
const path=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const SOUTHERN_MOUTH=path([28,96],[28,74],[28,45],[28,15],[28,6]);
export const SOUTHERN_I77_SB=path([28,423],[28,312],[28,202],[28,95],[28,22]);
export const SOUTHERN_I77_NB=path([5,22],[5,95],[5,202],[5,312],[5,423]);
export const SOUTHERN_TURN=path([28,23],[28,15],[26,7],[21,2],[16.5,1],[11,3],[7,8],[5,15],[5,23]);
export const SOUTHERN_EXITS=Object.freeze([
  Object.freeze({number:62,z:273,name:'S-56 · Old Richburg Rd',label:'Exit 62 · Old Richburg Rd',
    leave:path([28,319],[28,307],[31,297],[39,285],[51,276],[66,273],[82,273],[107,273]),
    rejoin:path([107,248],[85,248],[64,249],[50,248],[38,240],[32,230],[28,217],[28,204]),
    local:path([107,273],[119,272],[126,265],[125,257],[118,250],[107,248])}),
  Object.freeze({number:55,z:123,name:'SC-97 · Great Falls',label:'Exit 55 · SC-97 / Great Falls',
    leave:path([28,168],[28,157],[31,147],[39,135],[51,126],[66,123],[82,123],[111,123]),
    rejoin:path([111,89],[84,89],[64,89],[50,88],[38,80],[32,70],[28,57],[28,44]),
    local:path([111,123],[124,122],[134,114],[135,104],[130,94],[121,90],[111,89])}),
]);
const position=(x,z,heading)=>Object.freeze({x,z,heading});
export const SOUTHERN_I77_LINKS=Object.freeze([
  Object.freeze({id:'i77-south-exit65-beyond',from:'scene-corridor',to:SOUTHERN_I77,feature:'i77-south',
    label:'I-77 South · Exits 62 and 55',detail:'Stay in the signed southbound through lane. The Chester exit remains separate.',
    x:28,z:17,radius:5,axis:'z',edge:16,direction:-1,crossMin:24.3,crossMax:31.7,
    spawn:position(28,414,Math.PI),stage:'corridor',destination:'chester'}),
  Object.freeze({id:'i77-north-exit65-return',from:SOUTHERN_I77,to:'scene-corridor',feature:'i77-south',
    label:'I-77 North · Exit 65 / Rock Hill',detail:'Continue north toward the existing Chester and Rock Hill corridor.',
    x:5,z:409,radius:6,axis:'z',edge:407,direction:1,crossMin:-.5,crossMax:12.5,
    spawn:position(2.6,18,0),stage:'corridor',destination:'charlotte'}),
]);
